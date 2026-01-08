from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from datetime import datetime
import uuid

from sqlalchemy import or_, and_
from models import db, Payment, Order, OrderItem, CartItem, OrderStatus, User, Product

try:
    from user_backend.apis.notifications import notify_admin
except Exception:
    def notify_admin(*args, **kwargs):
        current_app.logger.debug("notify_admin not available.")

payments_bp = Blueprint("payments_bp", __name__, url_prefix="/api/payments")


def now_utc():
    return datetime.utcnow()


def try_find_payment(pid):
    if pid is None:
        return None
    try:
        p = Payment.query.get(pid)
        if p:
            return p
    except Exception:
        pass
    try:
        if isinstance(pid, str) and pid.isdigit():
            p = Payment.query.get(int(pid))
            if p:
                return p
    except Exception:
        pass
    try:
        q = Payment.query
        if hasattr(Payment, "payment_id"):
            p = q.filter(getattr(Payment, "payment_id") == pid).first()
            if p:
                return p
        if hasattr(Payment, "transaction_id"):
            p = q.filter(getattr(Payment, "transaction_id") == pid).first()
            if p:
                return p
    except Exception:
        pass
    return None


def try_find_order(oid):
    if oid is None:
        return None
    try:
        o = Order.query.get(oid)
        if o:
            return o
    except Exception:
        pass
    try:
        if isinstance(oid, str) and oid.isdigit():
            o = Order.query.get(int(oid))
            if o:
                return o
    except Exception:
        pass
    try:
        conds = []
        if hasattr(Order, "order_id"):
            conds.append(getattr(Order, "order_id") == oid)
        if hasattr(Order, "order_number"):
            conds.append(getattr(Order, "order_number") == oid)
        if hasattr(Order, "id"):
            conds.append(getattr(Order, "id") == oid)
        if conds:
            o = Order.query.filter(or_(*conds)).first()
            if o:
                return o
    except Exception:
        pass
    return None


def _normalize_method(method):
    if not method:
        return ""
    return str(method).strip().lower()


def _is_cod_method_name(method_name):
    mn = _normalize_method(method_name)
    return mn in ("cod", "cash_on_delivery", "cashondelivery", "cash-on-delivery", "cash on delivery")


@payments_bp.post("/initiate")
@jwt_required()
def initiate_payment():
    user_id = None
    try:
        user_id = int(get_jwt_identity())
    except Exception:
        user_id = None

    data = request.get_json(silent=True) or {}
    order_id = data.get("order_id")
    try:
        amount = float(data.get("amount") or 0)
    except Exception:
        amount = 0.0
    method = _normalize_method(data.get("method") or "card")

    if not order_id:
        return jsonify({"success": False, "message": "order_id required"}), 400

    order = try_find_order(order_id)
    if not order:
        return jsonify({"success": False, "message": "Order not found"}), 404

    existing = None
    try:
        q = Payment.query.filter_by(order_id=getattr(order, "order_id", None) or getattr(order, "id", None))
        q = q.filter(Payment.method == method, Payment.status == "pending")
        if user_id:
            q = q.filter(or_(Payment.user_id == user_id, Payment.user_id.is_(None)))
        if amount:
            q = q.filter(or_(Payment.amount == amount, Payment.amount.is_(None)))
        existing = q.order_by(Payment.payment_date.desc()).first()
    except Exception:
        existing = None

    if existing:
        try:
            if not getattr(existing, "transaction_id", None):
                existing.transaction_id = str(uuid.uuid4())
            if amount and (not getattr(existing, "amount", None)):
                existing.amount = amount
            existing.method = method
            if user_id:
                existing.user_id = existing.user_id or user_id
            db.session.add(existing)
            db.session.commit()
        except Exception:
            db.session.rollback()
            current_app.logger.exception("Failed to update existing pending payment record; will attempt to return it anyway.")
        pid_out = getattr(existing, "payment_id", None) or getattr(existing, "id", None)
        mock_url = f"/mock/pay/{pid_out}"
        return jsonify({
            "success": True,
            "payment_id": pid_out,
            "amount": existing.amount,
            "status": existing.status,
            "mock_url": mock_url,
            "order_id": getattr(order, "order_id", None) or getattr(order, "id", None),
            "message": "Re-using existing pending payment for this order/method."
        }), 200

    p = Payment(
        order_id=getattr(order, "order_id", None) or getattr(order, "id", None),
        method=method,
        amount=amount,
        status="pending",
        transaction_id=str(uuid.uuid4()),
        gateway="mock_gateway",
        gateway_response="{}",
        user_id=user_id
    )
    try:
        db.session.add(p)
        db.session.flush()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Failed to create Payment record")
        return jsonify({"success": False, "message": "Failed to create payment record"}), 500

    try:
        if hasattr(order, "payment_status"):
            order.payment_status = "pending"
        db.session.add(order)
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Failed to set order.payment_status pending (non-fatal)")

    pid_out = getattr(p, "payment_id", None) or getattr(p, "id", None)
    mock_url = f"/mock/pay/{pid_out}"
    return jsonify({
        "success": True,
        "payment_id": pid_out,
        "amount": p.amount,
        "status": p.status,
        "mock_url": mock_url,
        "order_id": getattr(order, "order_id", None) or getattr(order, "id", None)
    }), 201


@payments_bp.post("/confirm")
@jwt_required()
def confirm_payment():
    """
    Confirm payment after mock UI.
    """
    try:
        caller_id = int(get_jwt_identity())
    except Exception:
        caller_id = None

    caller = None
    caller_is_admin = False
    try:
        if caller_id:
            caller = User.query.get(caller_id)
            caller_is_admin = bool(getattr(caller, "is_admin", False))
    except Exception:
        caller = None
        caller_is_admin = False

    data = request.get_json(silent=True) or {}
    pid = data.get("payment_id")
    status = (data.get("status") or "").lower()
    tx = data.get("transaction_id") or str(uuid.uuid4())
    provided_order_id = data.get("order_id")
    allow_cod_mark_paid = data.get("allow_cod_mark_paid") in (True, "true", "1")

    if not pid and not provided_order_id:
        return jsonify({"success": False, "message": "payment_id or order_id required"}), 400
    if status not in ("success", "failed", "pending"):
        return jsonify({"success": False, "message": "invalid status"}), 400

    p = None
    if pid:
        p = try_find_payment(pid)

    order = None
    try:
        if p and getattr(p, "order_id", None):
            order = try_find_order(getattr(p, "order_id"))
        if not order and provided_order_id:
            order = try_find_order(provided_order_id)
    except Exception:
        order = None

    if not p and order:
        try:
            method_hint = _normalize_method(data.get("method") or "")
            q = Payment.query.filter_by(order_id=getattr(order, "order_id", None) or getattr(order, "id", None))
            q = q.filter(Payment.status == "pending")
            if method_hint:
                q = q.filter(Payment.method == method_hint)
            p = q.order_by(Payment.payment_date.desc()).first()
        except Exception:
            p = None

    if not p:
        return jsonify({"success": False, "message": "Payment record not found for update"}), 404

    if not order:
        try:
            if getattr(p, "order_id", None):
                order = try_find_order(getattr(p, "order_id"))
            if not order and provided_order_id:
                order = try_find_order(provided_order_id)
        except Exception:
            order = None

    pm = (getattr(p, "method", "") or "").strip().lower()
    is_cod = _is_cod_method_name(pm)

    if is_cod and status == "success":
        if not (allow_cod_mark_paid and caller_is_admin):
            current_app.logger.info(
                f"Blocked attempt to mark COD payment {getattr(p, 'payment_id', getattr(p, 'id', None))} as success. caller_id={caller_id} admin={caller_is_admin} allow_flag={allow_cod_mark_paid}"
            )
            return jsonify({
                "success": False,
                "message": "Cannot mark COD payment as success automatically. Admin override required."
            }), 403

    old_status = getattr(p, "status", None)

    try:
        p.status = status
        p.transaction_id = tx
        p.payment_date = now_utc()
        p.gateway_response = data.get("gateway_response") or f'{{"mock": "{status}"}}'
        db.session.add(p)
        db.session.flush()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Failed to save Payment updates")
        return jsonify({"success": False, "message": "Failed to save payment updates"}), 500

    if not order:
        try:
            db.session.commit()
        except Exception:
            db.session.rollback()
        return jsonify({
            "success": True,
            "payment": {
                "payment_id": getattr(p, "payment_id", None) or getattr(p, "id", None),
                "status": p.status,
                "transaction_id": p.transaction_id,
                "payment_date": p.payment_date.isoformat() if p.payment_date else None
            },
            "order": None,
            "message": "Payment updated; no linked order found on server."
        }), 200

    if status == "success":
        try:
            if hasattr(order, "payment_status"):
                order.payment_status = "paid"
            if hasattr(order, "order_status"):
                order.order_status = "Processing"
            elif hasattr(order, "status"):
                order.status = "Processing"

            # decrement stock for non-COD when payment actually succeeds (once)
            if not is_cod and old_status != "success":
                try:
                    raw_items = getattr(order, "order_items", None) or getattr(order, "items", None) or []
                    adjusted = []
                    for it in raw_items:
                        try:
                            prod_id = getattr(it, "product_id", None)
                            qty = int(getattr(it, "quantity", None) or 0)
                            if not prod_id or qty <= 0:
                                continue
                            product = getattr(it, "product", None)
                            if not product:
                                product = Product.query.get(prod_id)
                            if not product:
                                continue
                            if product.stock is None:
                                product.stock = 0
                            product.stock = max(0, int(product.stock) - qty)
                            db.session.add(product)
                            adjusted.append({"product_id": prod_id, "deducted": qty, "new_stock": product.stock})
                            if product.stock <= 10:
                                try:
                                    notify_admin(
                                        title="Low Stock Alert",
                                        message=f"{product.name} stock dropped to {product.stock}.",
                                        type="inventory",
                                        link="/inventory"
                                    )
                                except Exception:
                                    current_app.logger.debug("notify_admin optional")
                        except Exception:
                            current_app.logger.exception("Failed to decrement stock for order item; continuing.")
                            continue
                    if adjusted:
                        current_app.logger.info(f"Stock decremented on payment success for order {getattr(order, 'order_id', getattr(order, 'id', None))}: {adjusted}")
                except Exception:
                    current_app.logger.exception("Error while decrementing stock on payment success; continuing.")

            try:
                os_obj = OrderStatus(
                    order_id=getattr(order, "order_id", None) or getattr(order, "id", None),
                    status="processing",
                    description=data.get("note") or f"Payment confirmed (tx: {p.transaction_id})",
                    timestamp=now_utc(),
                    updated_by=(caller_id or getattr(order, "user_id", None))
                )
                db.session.add(os_obj)
            except Exception:
                current_app.logger.debug("OrderStatus not available; skipping log.")

            try:
                owner_id = getattr(order, "user_id", None) or getattr(order, "customer_id", None) or p.user_id
                if owner_id:
                    CartItem.query.filter_by(user_id=owner_id).delete(synchronize_session=False)
            except Exception:
                current_app.logger.exception("Failed to clear cart items after success; continuing.")

            db.session.add(order)
            db.session.add(p)
            db.session.commit()

            try:
                notify_admin(
                    title=f"New Order Received",
                    message=f"Order #{order.order_number} has been placed by User {order.user_id}(Paid).",
                    type="order",
                    link=f"/orders"
                )
            except Exception:
                current_app.logger.debug("notify_admin optional")

            return jsonify({
                "success": True,
                "payment": {
                    "payment_id": getattr(p, "payment_id", None) or getattr(p, "id", None),
                    "status": p.status,
                    "transaction_id": p.transaction_id,
                    "payment_date": p.payment_date.isoformat() if p.payment_date else None
                },
                "order": {
                    "order_id": getattr(order, "order_id", None) or getattr(order, "id", None),
                    "payment_status": getattr(order, "payment_status", None),
                    "order_status": getattr(order, "order_status", None) or getattr(order, "status", None)
                }
            }), 200
        except Exception as e:
            current_app.logger.exception("Failed to progress order on successful payment")
            try:
                db.session.rollback()
            except Exception:
                pass
            return jsonify({"success": False, "message": "Failed while confirming order", "details": str(e)}), 500

    else:
        try:
            try:
                if hasattr(order, "payment_status"):
                    order.payment_status = "failed"
                db.session.add(order)
                db.session.add(p)
                db.session.commit()
            except Exception:
                db.session.rollback()
                current_app.logger.exception("Failed to mark order payment_status failed")

            return jsonify({
                "success": True,
                "payment": {
                    "payment_id": getattr(p, "payment_id", None) or getattr(p, "id", None),
                    "status": p.status,
                    "transaction_id": p.transaction_id,
                    "payment_date": p.payment_date.isoformat() if p.payment_date else None
                },
                "order": {
                    "order_id": getattr(order, "order_id", None) or getattr(order, "id", None),
                    "payment_status": getattr(order, "payment_status", None),
                    "order_status": getattr(order, "order_status", None) or getattr(order, "status", None)
                },
                "message": "Payment failed — order preserved for retry (cart not cleared)."
            }), 200

        except Exception as e:
            current_app.logger.exception("Unexpected error in failed-payment cleanup logic")
            try:
                db.session.rollback()
            except Exception:
                pass
            return jsonify({"success": False, "message": "Server error", "details": str(e)}), 500


@payments_bp.post("/webhook/simulate")
def simulate_webhook():
    data = request.get_json(silent=True) or {}
    pid = data.get("payment_id")
    status = (data.get("status") or "").lower()
    tx = data.get("transaction_id") or str(uuid.uuid4())
    if not pid or status not in ("success", "failed", "pending"):
        return jsonify({"success": False, "message": "invalid payload"}), 400

    p = try_find_payment(pid)
    if not p:
        return jsonify({"success": False, "message": "Payment not found"}), 404

    with current_app.test_request_context(json={
        "payment_id": pid,
        "status": status,
        "transaction_id": tx,
        "allow_cod_mark_paid": data.get("allow_cod_mark_paid")
    }):
        return confirm_payment()
