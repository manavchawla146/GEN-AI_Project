# tests/test_user_orders_and_checkout.py

import json
import pytest
from flask_jwt_extended import create_access_token

from app import app
from models import db, User, Product, CartItem, Order, Payment


# -------------------------------------------------------------------
# User-side fixtures (do NOT touch admin fixtures in conftest.py)
# -------------------------------------------------------------------
@pytest.fixture(scope="function")
def normal_user(test_app):
    """
    Create a non-admin user and return its user_id (int).
    Using just the id avoids DetachedInstanceError in tests.
    """
    with test_app.app_context():
        user = User(
            full_name="Test User",
            email="user@test.com",
            is_admin=False,
        )
        try:
            user.set_password("test")
        except Exception:
            if hasattr(user, "password"):
                user.password = "test"
        db.session.add(user)
        db.session.commit()
        return user.user_id


@pytest.fixture(scope="function")
def user_headers(test_app, normal_user):
    """
    Auth header for the normal user.
    Identity is the user_id as string (matches your app).
    """
    with test_app.app_context():
        token = create_access_token(identity=str(normal_user))
    return {"Authorization": f"Bearer {token}"}


# -------------------------------------------------------------------
# Helper: pretty test-case report
# -------------------------------------------------------------------
def _print_case_report(title, endpoint, method, inputs, expected, resp):
    print("=" * 70)
    print(title)
    print(f"API Endpoint: {method} {endpoint}")
    print("Inputs:")
    print(json.dumps(inputs, indent=2))
    print("\nExpected:")
    print(json.dumps(expected, indent=2))
    print("-" * 70)
    print(f"ACTUAL STATUS: {resp.status_code}")
    print("ACTUAL RESPONSE (json):")
    try:
        print(json.dumps(resp.get_json(), indent=2))
    except Exception:
        print(resp.get_data(as_text=True))
    print()


# -------------------------------------------------------------------
# 1. CHECKOUT TESTS (cart-based POST /api/orders from cart_and_checkout.py)
# -------------------------------------------------------------------
def test_checkout_cod_clears_cart_and_creates_order(client, user_headers, normal_user):
    """
    1.1 Create Order – Success (COD, Shipping Applied, Cart Cleared)
    """
    # Create product with required fields (sku, main_image_url are NOT NULL)
    with app.app_context():
        product = Product(
            name="Dog Food",
            sku="DOG-TEST-001",
            price=200.0,
            stock=5,
            pet_type="dog",
            category_name="Food",
            main_image_url="/static/DOG-TEST-001.jpg",
            is_active=True,
        )
        db.session.add(product)
        db.session.commit()
        product_id = product.product_id

    # Add to cart
    add_payload = {"product_id": product_id, "quantity": 2}
    add_resp = client.post("/api/cart/add", json=add_payload, headers=user_headers)

    # Checkout with COD
    checkout_payload = {
        "shipping": {
            "name": "Test User",
            "address": "123 Street",
            "city": "Test City",
            "state": "TS",
            "zip": "560001",
        },
        "payment": {"method": "cod"},
        "promo_code": "",
    }
    resp = client.post("/api/orders", json=checkout_payload, headers=user_headers)

    expected = {
        "status_code": "200/201",
        "success": True,
        "shipping_applied": True,
        "payment_method": "cod",
        "cart_cleared": True,
        "payment_status": "pending",
    }
    _print_case_report(
        "1.1 Test Case: Create Order – Success (COD, Shipping Applied)",
        "/api/orders",
        "POST",
        {"cart_add": add_payload, "checkout": checkout_payload},
        expected,
        resp,
    )

    assert add_resp.status_code == 200
    assert resp.status_code in (200, 201)

    out = resp.get_json()
    assert out["success"] is True
    assert "order_id" in out

    with app.app_context():
        # Cart should be empty for this user (normal_user is user_id)
        cart_count = CartItem.query.filter_by(user_id=normal_user).count()
        assert cart_count == 0

        order = Order.query.get(out["order_id"])
        assert order is not None
        assert str(order.user_id) == str(normal_user)
        # COD orders keep payment_status pending
        assert (order.payment_status or "").lower() == "pending"

        payment = Payment.query.filter_by(order_id=order.order_id).first()
        assert payment is not None
        assert float(payment.amount) == pytest.approx(out["total"])


def test_checkout_fails_when_cart_empty(client, user_headers):
    """
    1.2 Create Order – Fail (Empty Cart)
    """
    checkout_payload = {
        "shipping": {
            "name": "Test User",
            "address": "123 Street",
            "city": "Test City",
            "state": "TS",
            "zip": "560001",
        },
        "payment": {"method": "card"},
        "promo_code": "",
    }
    resp = client.post("/api/orders", json=checkout_payload, headers=user_headers)

    expected = {
        "status_code": 400,
        "success": False,
        "message_contains": "Cart is empty",
    }
    _print_case_report(
        "1.2 Test Case: Create Order – Fail (Empty Cart)",
        "/api/orders",
        "POST",
        {"checkout": checkout_payload},
        expected,
        resp,
    )

    assert resp.status_code == 400
    data = resp.get_json()
    assert data["success"] is False
    assert "Cart is empty" in data.get("message", "")


# -------------------------------------------------------------------
# 2. ORDERS TESTS (GET /api/orders + cancel)
# -------------------------------------------------------------------
def test_list_orders_returns_user_orders(client, user_headers, normal_user):
    """
    2.1 List Orders – Returns Orders for Logged-in User
    """
    # Create product and place an order
    with app.app_context():
        product = Product(
            name="Cat Food",
            sku="CAT-TEST-001",
            price=150.0,
            stock=3,
            pet_type="cat",
            category_name="Food",
            main_image_url="/static/CAT-TEST-001.jpg",
            is_active=True,
        )
        db.session.add(product)
        db.session.commit()
        product_id = product.product_id

    # Add to cart
    client.post(
        "/api/cart/add",
        json={"product_id": product_id, "quantity": 1},
        headers=user_headers,
    )

    # Checkout (card)
    checkout_payload = {
        "shipping": {
            "name": "Test User",
            "address": "123 Street",
            "city": "Test City",
            "state": "TS",
            "zip": "560002",
        },
        "payment": {"method": "card"},
        "promo_code": "",
    }
    create_resp = client.post("/api/orders", json=checkout_payload, headers=user_headers)
    created = create_resp.get_json()
    order_id = created["order_id"]

    # List orders
    list_resp = client.get("/api/orders", headers=user_headers)

    expected = {
        "status_code": 200,
        "success": True,
        "contains_order_id": order_id,
    }
    _print_case_report(
        "2.1 Test Case: List Orders – Returns User Orders",
        "/api/orders",
        "GET",
        {"note": "No body for GET; order created via prior POST /api/orders"},
        expected,
        list_resp,
    )

    assert create_resp.status_code in (200, 201)
    assert created["success"] is True

    assert list_resp.status_code == 200
    data = list_resp.get_json()
    assert data["success"] is True
    assert isinstance(data["orders"], list)
    returned_ids = {o["order_id"] for o in data["orders"] if "order_id" in o}
    assert order_id in returned_ids


def test_cancel_order_restores_stock(client, user_headers, normal_user):
    """
    2.2 Cancel Order – Status Updated & Stock Restored
    """
    # Create product
    with app.app_context():
        product = Product(
            name="Bird Toy",
            sku="BIRD-TEST-001",
            price=100.0,
            stock=10,
            pet_type="bird",
            category_name="Toys",
            main_image_url="/static/BIRD-TEST-001.jpg",
            is_active=True,
        )
        db.session.add(product)
        db.session.commit()
        initial_stock = product.stock
        product_id = product.product_id

    # Add to cart and create order (card)
    client.post(
        "/api/cart/add",
        json={"product_id": product_id, "quantity": 2},
        headers=user_headers,
    )

    checkout_payload = {
        "shipping": {
            "name": "Test User",
            "address": "123 Street",
            "city": "Test City",
            "state": "TS",
            "zip": "560003",
        },
        "payment": {"method": "card"},
        "promo_code": "",
    }
    create_resp = client.post(
        "/api/orders",
        json=checkout_payload,
        headers=user_headers,
    )
    created = create_resp.get_json()
    order_id = created["order_id"]

    # Before cancel: stock should be reduced by 2
    with app.app_context():
        p = Product.query.get(product_id)
        assert p is not None
        assert p.stock == initial_stock - 2

    # Cancel the order
    cancel_payload = {"reason": "Changed my mind"}
    cancel_resp = client.patch(
        f"/api/orders/{order_id}/cancel",
        json=cancel_payload,
        headers=user_headers,
    )

    expected = {
        "status_code": 200,
        "success": True,
        "order_status": "cancelled",
        "stock_restored_to": initial_stock,
    }
    _print_case_report(
        "2.2 Test Case: Cancel Order – Stock Restored",
        f"/api/orders/{order_id}/cancel",
        "PATCH",
        {"cancel": cancel_payload, "checkout": checkout_payload},
        expected,
        cancel_resp,
    )

    out = cancel_resp.get_json()
    assert cancel_resp.status_code == 200
    assert out["success"] is True
    assert out["order"]["order_status"].lower() == "cancelled"

    # After cancel: stock should be restored
    with app.app_context():
        p = Product.query.get(product_id)
        assert p is not None
        assert p.stock == initial_stock
