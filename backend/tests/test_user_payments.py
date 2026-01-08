# tests/test_user_payments.py
import json
import uuid

from app import app
from models import db, User, Product, CartItem, Order, Payment
# Fixtures from conftest: client, normal_user, non_admin_headers, auth_headers
# Note: auth_headers is an admin token; non_admin_headers is normal user token

# -------------------------------------------------------------------
# Helper: pretty test-case report (copied so this file is standalone)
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
# 3. PAYMENT API TESTS (initiate, confirm, webhook simulate)
# Uses fixtures from conftest.py:
#   client, normal_user, non_admin_headers (user), auth_headers (admin)
# -------------------------------------------------------------------

def test_payments_initiate_creates_pending_payment(client, non_admin_headers, normal_user):
    """
    3.1 Initiate Payment – Creates pending payment and returns mock_url
    """
    with client.application.app_context():
        # create an order with required non-null fields
        o = Order(
            order_number=f"TEST-{uuid.uuid4().hex[:8]}",
            user_id=normal_user,
            subtotal=0.0,
            total_price=123.45,
            payment_method="card",
            payment_status=None,
            order_status="Created",
        )
        db.session.add(o)
        db.session.commit()
        order_id = getattr(o, "order_id", None) or getattr(o, "id", None)

    payload = {"order_id": order_id, "amount": 123.45, "method": "card"}
    resp = client.post("/api/payments/initiate", json=payload, headers=non_admin_headers)

    expected = {
        "status_code": 200 or 201,
        "success": True,
        "status": "pending",
        "contains": ["payment_id", "mock_url", "amount"],
    }
    _print_case_report(
        "3.1 Test Case: Initiate Payment – Creates pending payment",
        "/api/payments/initiate",
        "POST",
        payload,
        expected,
        resp,
    )

    assert resp.status_code in (200, 201)
    out = resp.get_json()
    assert out.get("success") is True
    assert "payment_id" in out
    assert out.get("status") == "pending"

    # verify DB row exists
    with client.application.app_context():
        pid = out.get("payment_id")
        p = Payment.query.get(pid)
        assert p is not None
        assert (getattr(p, "status", "") or "").lower() == "pending"


def test_confirm_payment_success_marks_order_paid_and_clears_cart(client, non_admin_headers, normal_user):
    """
    3.2 Confirm Payment – Success path sets order paid, processing and clears cart
    """
    with client.application.app_context():
        # create product (CartItem requires valid product_id)
        product = Product(
            name="PayTestProd",
            sku=f"PAY-TEST-{uuid.uuid4().hex[:6]}",
            price=50.0,
            stock=10,
            pet_type="dog",
            category_name="Misc",
            main_image_url="/static/PAY-TEST-001.jpg",
            is_active=True,
        )
        db.session.add(product)
        db.session.commit()
        prod_id = product.product_id

        # create order with required non-null fields
        order = Order(
            order_number=f"TEST-{uuid.uuid4().hex[:8]}",
            user_id=normal_user,
            subtotal=50.0,
            total_price=100.0,
            payment_method="card",
            payment_status=None,
            order_status="Created",
        )
        db.session.add(order)
        db.session.commit()
        order_id = getattr(order, "order_id", None) or getattr(order, "id", None)

        # create pending payment row (mimic initiate)
        p = Payment(
            order_id=order_id,
            method="card",
            amount=100.0,
            status="pending",
            transaction_id="tx-init-" + str(order_id),
            gateway="mock_gateway",
            gateway_response="{}",
            user_id=normal_user
        )
        db.session.add(p)
        db.session.commit()
        payment_id = getattr(p, "payment_id", None) or getattr(p, "id", None)

        # add a cart item that should be cleared on success
        ci = CartItem(user_id=normal_user, product_id=prod_id, quantity=1)
        db.session.add(ci)
        db.session.commit()

    # Confirm payment success
    payload = {"payment_id": payment_id, "status": "success", "transaction_id": "tx-confirm-1"}
    resp = client.post("/api/payments/confirm", json=payload, headers=non_admin_headers)

    expected = {
        "status_code": 200,
        "success": True,
        "payment_status": "success/paid",
        "order_payment_status": "paid",
        "order_status": "Processing",
        "cart_cleared": True,
    }
    _print_case_report(
        "3.2 Test Case: Confirm Payment – Success (order paid & cart cleared)",
        "/api/payments/confirm",
        "POST",
        payload,
        expected,
        resp,
    )

    assert resp.status_code == 200
    out = resp.get_json()
    assert out.get("success") is True

    # verify DB changes
    with client.application.app_context():
        p = Payment.query.get(payment_id)
        assert p is not None
        assert (getattr(p, "status", "") or "").lower() == "success"
        o = Order.query.get(order_id)
        assert o is not None
        assert (getattr(o, "payment_status", "") or "").lower() == "paid"
        # order status should be Processing (or equivalent)
        os_val = (getattr(o, "order_status", None) or getattr(o, "status", None) or "").lower()
        assert "process" in os_val
        # cart should be cleared for this user
        cart_count = CartItem.query.filter_by(user_id=normal_user).count()
        assert cart_count == 0


def test_confirm_payment_failed_preserves_order_and_cart(client, non_admin_headers, normal_user):
    """
    3.3 Confirm Payment – Failed path does NOT clear cart and preserves order
    """
    with client.application.app_context():
        # create product for cart item
        product = Product(
            name="FailTestProd",
            sku=f"FAIL-TEST-{uuid.uuid4().hex[:6]}",
            price=20.0,
            stock=5,
            pet_type="cat",
            category_name="Toys",
            main_image_url="/static/FAIL-TEST.jpg",
            is_active=True,
        )
        db.session.add(product)
        db.session.commit()
        prod_id = product.product_id

        # create order with required non-null fields
        order = Order(
            order_number=f"TEST-{uuid.uuid4().hex[:8]}",
            user_id=normal_user,
            subtotal=20.0,
            total_price=20.0,
            payment_method="card",
            payment_status=None,
            order_status="Created",
        )
        db.session.add(order)
        db.session.commit()
        order_id = getattr(order, "order_id", None) or getattr(order, "id", None)

        p = Payment(order_id=order_id, method="card", amount=20.0, status="pending", transaction_id="tx-fail-init", user_id=normal_user)
        db.session.add(p)
        db.session.commit()
        payment_id = getattr(p, "payment_id", None) or getattr(p, "id", None)

        # add cart item to ensure it is preserved on failure
        ci = CartItem(user_id=normal_user, product_id=prod_id, quantity=1)
        db.session.add(ci)
        db.session.commit()

    payload = {"payment_id": payment_id, "status": "failed", "transaction_id": "tx-failed-1"}
    resp = client.post("/api/payments/confirm", json=payload, headers=non_admin_headers)

    expected = {
        "status_code": 200,
        "success": True,
        "payment_status": "failed",
        "cart_preserved": True,
    }
    _print_case_report(
        "3.3 Test Case: Confirm Payment – Failed (cart preserved)",
        "/api/payments/confirm",
        "POST",
        payload,
        expected,
        resp,
    )

    assert resp.status_code == 200
    out = resp.get_json()
    assert out.get("success") is True
    with client.application.app_context():
        p = Payment.query.get(payment_id)
        assert p is not None and (getattr(p, "status", "") or "").lower() == "failed"
        o = Order.query.get(order_id)
        assert o is not None
        # cart should still contain items
        cart_count = CartItem.query.filter_by(user_id=normal_user).count()
        assert cart_count >= 1


def test_confirm_payment_cod_requires_admin_override(client, non_admin_headers, auth_headers, normal_user, admin_user):
    """
    3.4 Confirm Payment – COD cannot be marked success by normal user (403)
    """
    with client.application.app_context():
        # create order + cod payment
        order = Order(
            order_number=f"TEST-{uuid.uuid4().hex[:8]}",
            user_id=normal_user,
            subtotal=10.0,
            total_price=10.0,
            payment_method="cod",
            payment_status=None,
            order_status="Created",
        )
        db.session.add(order)
        db.session.commit()
        order_id = getattr(order, "order_id", None) or getattr(order, "id", None)

        p = Payment(order_id=order_id, method="cod", amount=10.0, status="pending", transaction_id="tx-cod-init", user_id=normal_user)
        db.session.add(p)
        db.session.commit()
        payment_id = getattr(p, "payment_id", None) or getattr(p, "id", None)

    # normal user tries to mark COD payment as success -> should be forbidden (403)
    payload = {"payment_id": payment_id, "status": "success", "transaction_id": "tx-cod-try"}
    resp = client.post("/api/payments/confirm", json=payload, headers=non_admin_headers)

    expected = {
        "status_code": 403,
        "success": False,
        "message_contains": "Admin override required"  # approximate
    }
    _print_case_report(
        "3.4 Test Case: Confirm Payment – COD protection (normal user blocked)",
        "/api/payments/confirm",
        "POST",
        payload,
        expected,
        resp,
    )

    assert resp.status_code in (403, 400)

    # Now use admin headers fixture (auth_headers) to mark as success with override
    payload_admin = {"payment_id": payment_id, "status": "success", "transaction_id": "tx-cod-admin", "allow_cod_mark_paid": True}
    resp_admin = client.post("/api/payments/confirm", json=payload_admin, headers=auth_headers)

    _print_case_report(
        "3.4b Test Case: Confirm Payment – COD admin override",
        "/api/payments/confirm",
        "POST",
        payload_admin,
        {"status_code": 200, "success": True},
        resp_admin,
    )

    assert resp_admin.status_code == 200
    out = resp_admin.get_json()
    assert out.get("success") is True
