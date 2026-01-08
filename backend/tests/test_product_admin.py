import pytest
from models import db, Product

def test_create_product_success(client, auth_headers):
    payload = {"name": "Simple Dog Food", "sku": "SIMPLE-001", "price": 550.0, 
               "category_name": "Food",  "pet_type": "dog",            
               "description": "A simple test product", 
               "main_image_url":"/paws.png", "stock": 15}   
    resp = client.post("/api/admin/products", json=payload, headers=auth_headers)
    print("CREATE SUCCESS ->")
    print("Status Code:", resp.status_code)
    print("JSON Output:", resp.get_data(as_text=True))

    assert resp.status_code in (200, 201)

    with client.application.app_context():
        p = Product.query.filter_by(sku=payload["sku"]).first()
        assert p is not None
        assert p.name == payload["name"]

def test_create_product_missing_fields(client, auth_headers):
    payload = {"sku": "SIMPLE-002", "price": 100.0, "pet_type": "dog"}
    resp = client.post("/api/admin/products", json=payload, headers=auth_headers)
    print("MISSING FIELDS ->")
    print("Status Code:", resp.status_code)
    print("JSON Output:", resp.get_data(as_text=True))
    assert resp.status_code == 400

def test_create_product_requires_admin(client, non_admin_headers):
    payload = {
        "name": "NoAccess",
        "sku": "NO-001",
        "price": 100.0,
        "category_name": "Food",
        "pet_type": "dog"
    }
    resp = client.post("/api/admin/products", json=payload, headers=non_admin_headers)
    print("FORBIDDEN (NON ADMIN) ->")
    print("Status Code:", resp.status_code)
    print("Actual Output:", resp.get_data(as_text=True))
    assert resp.status_code == 403

def test_update_status_inactive(client, auth_headers):
    with client.application.app_context():
        p = Product(name="StatusTest", sku="ST-001", price=50.0, category_name="Food", 
                    pet_type="dog", is_active=True, main_image_url="/paws.png", stock=15)
        db.session.add(p)
        db.session.commit()
        pid = p.product_id  

    resp = client.put(f"/api/admin/products/{pid}", json={"status": "inactive"}, headers=auth_headers)
    print("UPDATE Product->", pid)
    print("Status Code:", resp.status_code)
    print("JSON Output:", resp.get_data(as_text=True))
    assert resp.status_code == 200

    with client.application.app_context():
        p2 = db.session.get(Product, pid)
        assert p2 is not None
        assert p2.is_active is False

def test_delete_product_success(client, auth_headers):
    with client.application.app_context():
        p = Product(name="DeleteMe", sku="DEL-001", price=100,
                   category_name="Food", pet_type="dog",
                   main_image_url="/paws.png", stock=5)
        db.session.add(p)
        db.session.commit()
        pid = p.product_id

    resp = client.delete(f"/api/admin/products/{pid}", headers=auth_headers)
    print("DELETE Product->", pid)
    print("Status Code:", resp.status_code)
    print("JSON Output:", resp.get_data(as_text=True))
    assert resp.status_code == 200

    with client.application.app_context():
        assert db.session.get(Product, pid) is None

def test_upload_image_no_file(client, auth_headers):
    url = "/api/admin/upload-product-image"
    resp = client.post(url, data={}, content_type="multipart/form-data", headers=auth_headers)
    print("UPLOAD Image->")
    print("Status Code:", resp.status_code)
    print("Actual Output:", resp.get_data(as_text=True))
    assert resp.status_code == 400
    