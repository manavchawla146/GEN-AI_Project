import pytest
from models import db, User, Order

def test_update_user_status_success(client, auth_headers):
    with client.application.app_context():
        u = User(full_name="testuser123", email="testuser@dummy.com",
            is_admin=False, is_active=True)
        db.session.add(u)
        db.session.commit()
        user_id = u.user_id
    url = f"/api/admin/users/{user_id}"
    resp = client.put(url, json={"is_active": False}, headers=auth_headers)
    print("UPDATE User Status->", user_id)
    print("Status Code:", resp.status_code)
    print("JSON Output:", resp.get_data(as_text=True))
    assert resp.status_code == 200

    with client.application.app_context():
        u2 = db.session.get(User, user_id)
        assert u2 is not None
        assert u2.is_active is False

def test_update_user_fail_pending_orders(client, auth_headers):
    with client.application.app_context():
        u = User(full_name="pending_order_user", email="pending@dummy.com",
            is_admin=False, is_active=True)
        db.session.add(u)
        db.session.commit()
        order = Order(user_id=u.user_id, order_status="Processing",
                      order_number="ORD123", subtotal=100,
                      total_price=100, payment_method="cod")
        db.session.add(order)
        db.session.commit()
        user_id = u.user_id
    url = f"/api/admin/users/{user_id}"
    resp = client.put(url, json={"is_active": False}, headers=auth_headers)
    print("FAIL PENDING Orders ->", user_id)
    print("Status Code:", resp.status_code)
    print("JSON Output:", resp.get_data(as_text=True))
    assert resp.status_code == 400

    with client.application.app_context():
        u2 = db.session.get(User, user_id)
        assert u2 is not None
        assert u2.is_active is True   # unchanged
