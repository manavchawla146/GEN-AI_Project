import pytest
from models import db, Order
from flask_jwt_extended import create_access_token
from datetime import datetime


def test_update_order_status_shipped_success(client, auth_headers):
    with client.application.app_context():
        o = Order(
            user_id=1,
            order_number="ORD123",
            subtotal=100,
            total_price=100,
            payment_method="cod",
            order_status="Processing",
)

        
        db.session.add(o)
        db.session.commit()
        order_id = o.order_id

    payload = {
        "status": "shipped",
        "description": "Admin shipped"
    }

    resp = client.post(f"/api/admin/orders/{order_id}/status",
                       json=payload, headers=auth_headers)

    print("SHIPPED ->", order_id)
    print("Status:", resp.status_code)
    print("Output:", resp.get_data(as_text=True))

    assert resp.status_code == 200

    with client.application.app_context():
        updated = db.session.get(Order, order_id)
        assert updated.order_status == "shipped"



def test_update_order_status_cancelled_success(client, auth_headers):
    with client.application.app_context():
        o = Order(
            user_id=1,
            order_number="ORD123",
            subtotal=100,
            total_price=100,
            payment_method="cod",
            order_status="Processing",
        )
        db.session.add(o)
        db.session.commit()
        order_id = o.order_id

    payload = {
        "status": "cancelled",
        "description": "Admin cancelled",
        "cancellation_reason": "Out of stock"
    }

    resp = client.post(f"/api/admin/orders/{order_id}/status",
                       json=payload, headers=auth_headers)

    print("CANCELLED ->", order_id)
    print("Status:", resp.status_code)
    print("Output:", resp.get_data(as_text=True))

    assert resp.status_code == 200

    with client.application.app_context():
        updated = db.session.get(Order, order_id)
        assert updated.order_status == "cancelled"
        assert updated.cancellation_reason == "Out of stock"


def test_update_order_status_completed_success(client, auth_headers):
    with client.application.app_context():
        o = Order(
            user_id=1,
            order_number="ORD123",
            subtotal=100,
            total_price=100,
            payment_method="cod",
            order_status="Processing",)
        db.session.add(o)
        db.session.commit()
        order_id = o.order_id

    payload = {
        "status": "completed",
        "description": "Order completed"
    }

    resp = client.post(f"/api/admin/orders/{order_id}/status",
                       json=payload, headers=auth_headers)

    print("COMPLETED->", order_id)
    print("Status:", resp.status_code)
    print("Output:", resp.get_data(as_text=True))

    assert resp.status_code == 200

    with client.application.app_context():
        updated = db.session.get(Order, order_id)
        assert updated.order_status == "completed"

def test_update_order_status_not_found(client, auth_headers):
    fake_id = 999999

    payload = {
        "status": "shipped",
        "description": "Should fail"
    }

    resp = client.post(f"/api/admin/orders/{fake_id}/status",
                       json=payload, headers=auth_headers)

    print("\n ORDER ->", fake_id)
    print("Status:", resp.status_code)
    print("Output:", resp.get_data(as_text=True))
    assert resp.status_code == 404
    assert "Not Found" in resp.get_data(as_text=True)
