import os
import sys
import json
import pytest
from datetime import datetime

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from models import db, Order, OrderItem
from app import create_app

def test_create_shipment_success(client, auth_headers):
    with client.application.app_context():
        order = Order(
            user_id=1,
            order_number="ORD123",
            subtotal=100,
            total_price=100,
            payment_method="cod",
            order_status="Processing",
        )
        db.session.add(order)
        db.session.commit()

        order_id = order.order_id

    payload = {
        "carrier": "BlueDart",
        "tracking_number": "BD123456789",
        "notes": "Handle with care"
    }

    resp = client.post(
        f"/api/admin/orders/{order_id}/shipments",
        json=payload,
        headers=auth_headers
    )

    print("\nCREATE SHIPMENT ->", order_id)
    print("Status Code:", resp.status_code)
    print("Response:", resp.get_data(as_text=True))

    assert resp.status_code == 201
    with client.application.app_context():
        updated_order = db.session.get(Order, order_id)
        assert updated_order.order_status == "shipped"

def test_create_shipment_not_found(client, auth_headers):

    payload = {
        "carrier": "BlueDart",
        "tracking_number": "BD123456789"
    }

    resp = client.post(
        "/api/admin/orders/999999/shipments",
        json=payload,
        headers=auth_headers
    )

    print("\nCREATE SHIPMENT (Not Found) -> 999999")
    print("Status Code:", resp.status_code)
    print("Response:", resp.get_data(as_text=True))

    assert resp.status_code == 404
    assert "Not Found" in resp.get_data(as_text=True)
