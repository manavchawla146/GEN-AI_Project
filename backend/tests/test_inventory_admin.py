import pytest
from models import db, Product, Inventory, PromotionSubscription

def test_adjust_inventory_success(client, auth_headers):
    with client.application.app_context():
        p = Product(name="Test Product", sku="SKU1", price=100, stock=0,
                    main_image_url="img.jpg", category_name="Cat", pet_type="Dog")
        db.session.add(p); db.session.commit()
        inv = Inventory(product_id=p.product_id, current_stock=15, reorder_level=5,
                         max_capacity=100, stock_status="in_stock")
        db.session.add(inv); db.session.commit()
        inventory_id = inv.inventory_id
    url = "/api/admin/inventory/adjust"
    payload = {"inventory_id": inventory_id, "quantity_change": 5}

    resp = client.post(url, json=payload, headers=auth_headers)
    print("ADJUST Inventory ->", inventory_id)
    print("Status Code:", resp.status_code)
    print("JSON Output:", resp.get_data(as_text=True))
    assert resp.status_code == 200

    with client.application.app_context():
        refreshed = db.session.get(Inventory, inventory_id)
        assert refreshed.current_stock == 20
        assert refreshed.stock_status in ("in_stock", "low_stock", "out_of_stock")

def test_notify_subscribers_fail_no_subscribers(client, auth_headers):
    with client.application.app_context():
        PromotionSubscription.query.delete()
        db.session.commit()
    url = "/api/admin/inventory/notify-subscribers"
    payload = {"product_names": ["Dog Food"]}

    resp = client.post(url, json=payload, headers=auth_headers)
    print("NOTIFY Subscribers FAIL -> No active subscribers")
    print("Status Code:", resp.status_code)
    print("Actual Output:", resp.get_data(as_text=True))
    assert resp.status_code == 200

