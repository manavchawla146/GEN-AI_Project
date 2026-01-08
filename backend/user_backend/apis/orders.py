from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from sqlalchemy.exc import SQLAlchemyError
from datetime import datetime
from user_backend.apis.notifications import notify_admin
import random
import string
import uuid

from models import (
    db,
    Product,
    Order,
    OrderItem,
    CartItem,
    OrderStatus,
    User,
    Shipment,
    Payment,
)

orders_bp = Blueprint("orders", __name__, url_prefix="/api")


def gen_order_number(prefix="PETTRY"):
    dt = datetime.utcnow().strftime("%Y%m%d")
    rand = "".join(random.choices(string.ascii_uppercase + string.digits, k=5))
    return f"{prefix}-{dt}-{rand}"


def _normalize_method(m):
    if not m:
        return ""
    return str(m).strip().lower()


def _is_cod_method(m):
    nm = _normalize_method(m)
    return nm in ("cod", "cash_on_delivery", "cashondelivery", "cash-on-delivery", "cash on delivery")


def try_get_price_from_product(p):
    if not p:
        return 0.0
    for attr in (
        "current_price",
        "price",
        "discount_price",
        "selling_price",
        "mrp",
        "base_price",
        "baseprice",
        "unit_price",
        "amount",
    ):
        if hasattr(p, attr):
            try:
                val = getattr(p, attr)
                if val is None:
                    continue
                return float(val)
            except Exception:
                continue
    return 0.0


def safe_set(instance, name, value):
    try:
        tbl = getattr(type(instance), "__table__", None)
        if tbl is not None:
            colnames = [c.key for c in tbl.columns]
            if name in colnames:
                setattr(instance, name, value)
                return True
            return False
        if hasattr(type(instance), name):
            setattr(instance, name, value)
            return True
        return False
    except Exception:
        return False


def build_order_item_kwargs_from_columns(new_order_pk, oi_cols, it_dict):
    kw = {}
    for col in oi_cols:
        cname = col.key
        if getattr(col, "primary_key", False):
            continue
        if cname in ("order_id",):
            kw[cname] = new_order_pk
        elif cname in ("product_id",):
            kw[cname] = it_dict.get("product_id")
        elif cname in ("product_name", "name", "title"):
            kw[cname] = it_dict.get("name") or "Item"
        elif cname in ("quantity", "qty"):
            kw[cname] = int(it_dict.get("quantity", 1) or 1)
        elif cname in ("price_at_purchase", "price", "unit_price", "product_price", "amount"):
            kw[cname] = round(it_dict.get("price") or 0.0, 2)
        elif cname in ("discount_at_purchase", "discount"):
            kw[cname] = float(it_dict.get("discount", 0) or 0)
        elif cname in ("total_price", "line_total", "total"):
            kw[cname] = round(
                it_dict.get("line_total")
                or (it_dict.get("price", 0) * it_dict.get("quantity", 1))
                or 0,
                2,
            )
    for col in oi_cols:
        cname = col.key
        if getattr(col, "primary_key", False):
            continue
        if not col.nullable and col.default is None and cname not in kw:
            if cname in ("product_name", "name", "title"):
                kw[cname] = it_dict.get("name") or "Item"
            elif cname in ("quantity", "qty"):
                kw[cname] = int(it_dict.get("quantity", 1) or 1)
            elif cname in ("product_id",):
                kw[cname] = it_dict.get("product_id")
            elif cname in ("total_price", "line_total", "price_at_purchase"):
                kw[cname] = round(
                    it_dict.get("line_total")
                    or (it_dict.get("price", 0) * it_dict.get("quantity", 1))
                    or 0,
                    2,
                )
            else:
                try:
                    py_type = col.type.python_type
                except Exception:
                    py_type = None
                if py_type is str:
                    kw[cname] = ""
                else:
                    try:
                        kw[cname] = 0
                    except Exception:
                        kw[cname] = None
    kw = {k: v for k, v in kw.items() if v is not None}
    return kw


@orders_bp.get("/orders")
@jwt_required()
def list_orders():
    try:
        user_id_raw = get_jwt_identity()
        user_id = int(user_id_raw) if user_id_raw is not None else None
    except Exception:
        return jsonify({"success": False, "message": "Invalid token"}), 401

    try:
        q = Order.query.filter_by(user_id=user_id)
        tbl = getattr(Order, "__table__", None)
        if tbl is not None:
            cols = [c.key for c in tbl.columns]
            if "created_at" in cols:
                q = q.order_by(Order.created_at.desc())
            elif "order_date" in cols:
                q = q.order_by(Order.order_date.desc())
        orders = q.all()
    except Exception:
        current_app.logger.exception("Failed to load orders")
        return jsonify({"success": False, "message": "Failed to load orders"}), 500

    out = []
    for o in orders:
        items_list = []
        try:
            raw_items = getattr(o, "order_items", None) or getattr(o, "items", None) or []
            for it in raw_items:
                price_val = None
                for cand in ("price_at_purchase", "price", "unit_price", "product_price", "amount"):
                    price_val = getattr(it, cand, None)
                    if price_val is not None:
                        break
                items_list.append(
                    {
                        "id": getattr(it, "order_item_id", None) or getattr(it, "id", None),
                        "product_id": getattr(it, "product_id", None),
                        "name": getattr(it, "product_name", None) or getattr(it, "name", None) or getattr(it, "title", None),
                        "price": float(price_val or 0),
                        "quantity": int(getattr(it, "quantity", 1) or 1),
                    }
                )
        except Exception:
            items_list = []

        shipments_list = []
        try:
            raw_shipments = getattr(o, "shipments", None) or []
            for s in raw_shipments:
                shipments_list.append(
                    {
                        "shipment_id": getattr(s, "shipment_id", None),
                        "carrier": getattr(s, "carrier", None),
                        "tracking_number": getattr(s, "tracking_number", None),
                        "status": getattr(s, "status", None),
                    }
                )
        except Exception:
            shipments_list = []

        total_val = None
        for cand in ("total_price", "total_amount", "total", "amount", "grand_total"):
            total_val = getattr(o, cand, None)
            if total_val is not None:
                break

        out.append(
            {
                "order_id": getattr(o, "order_id", None) or getattr(o, "id", None),
                "status": getattr(o, "order_status", None) or getattr(o, "status", None),
                "created_at": getattr(o, "created_at", None) or getattr(o, "order_date", None) or None,
                "total": float(total_val or 0),
                "items": items_list,
                "shipments": shipments_list,
            }
        )

    return jsonify({"success": True, "orders": out}), 200


@orders_bp.get("/orders/<int:order_id>")
@jwt_required()
def get_order(order_id):
    try:
        user_id_raw = get_jwt_identity()
        user_id = int(user_id_raw) if user_id_raw is not None else None
    except Exception:
        return jsonify({"success": False, "message": "Invalid token"}), 401

    try:
        order = Order.query.get(order_id)
        if not order:
            return jsonify({"success": False, "message": "Order not found"}), 404

        owner_id = getattr(order, "user_id", None) or getattr(order, "customer_id", None)
        if owner_id is not None and int(owner_id) != int(user_id):
            try:
                u = User.query.get(user_id)
                if not (u and getattr(u, "is_admin", False)):
                    return jsonify({"success": False, "message": "Not authorized to view this order"}), 403
            except Exception:
                return jsonify({"success": False, "message": "Not authorized to view this order"}), 403

  
        items = []
        raw_items = getattr(order, "order_items", None) or getattr(order, "items", None) or []
        for it in raw_items:
            price_val = None
            for cand in ("price_at_purchase", "price", "unit_price", "product_price", "amount"):
                price_val = getattr(it, cand, None)
                if price_val is not None:
                    break
            items.append(
                {
                    "id": getattr(it, "order_item_id", None) or getattr(it, "id", None),
                    "product_id": getattr(it, "product_id", None),
                    "name": getattr(it, "product_name", None) or getattr(it, "name", None) or getattr(it, "title", None),
                    "price": float(price_val or 0),
                    "quantity": int(getattr(it, "quantity", 1) or 1),
                    "total_price": float(getattr(it, "total_price", None) or (float(price_val or 0) * int(getattr(it, "quantity", 1) or 1))),
                }
            )

       
        shipments = []
        raw_shipments = getattr(order, "shipments", None) or []
        for s in raw_shipments:
            shipments.append(
                {
                    "shipment_id": getattr(s, "shipment_id", None),
                    "carrier": getattr(s, "carrier", None),
                    "tracking_number": getattr(s, "tracking_number", None),
                    "status": getattr(s, "status", None),
                    "shipped_at": getattr(s, "shipped_at", None),
                    "delivered_at": getattr(s, "delivered_at", None),
                    "notes": getattr(s, "notes", None),
                }
            )

        
        payments = []
        raw_payments = getattr(order, "payments", None) or []
        for p in raw_payments:
            payments.append(
                {
                    "payment_id": getattr(p, "payment_id", None),
                    "method": getattr(p, "method", None),
                    "amount": float(getattr(p, "amount", 0) or 0),
                    "status": getattr(p, "status", None),
                    "transaction_id": getattr(p, "transaction_id", None),
                    "payment_date": getattr(p, "payment_date", None),
                }
            )

        total_val = None
        for cand in ("total_price", "total_amount", "total", "amount", "grand_total"):
            total_val = getattr(order, cand, None)
            if total_val is not None:
                break

        resp = {
            "order_id": getattr(order, "order_id", None) or getattr(order, "id", None),
            "order_number": getattr(order, "order_number", None),
            "status": getattr(order, "order_status", None) or getattr(order, "status", None),
            "payment_status": getattr(order, "payment_status", None),
            "payment_method": getattr(order, "payment_method", None),
            "created_at": getattr(order, "created_at", None) or getattr(order, "order_date", None),
            "subtotal": float(getattr(order, "subtotal", 0) or 0),
            "total": float(total_val or 0),
            "items": items,
            "shipments": shipments,
            "payments": payments,
            "notes": getattr(order, "notes", None),
        }

        return jsonify({"success": True, "order": resp}), 200

    except SQLAlchemyError as e:
        current_app.logger.exception("DB error while retrieving order")
        return jsonify({"success": False, "message": "Database error", "details": str(e)}), 500
    except Exception as e:
        current_app.logger.exception("Unexpected error while retrieving order")
        return jsonify({"success": False, "message": "Server error", "details": str(e)}), 500


@orders_bp.patch("/orders/<int:order_id>/cancel")
@jwt_required()
def cancel_order(order_id):
    try:
        user_id_raw = get_jwt_identity()
        user_id = int(user_id_raw) if user_id_raw is not None else None
    except Exception:
        return jsonify({"success": False, "message": "Invalid token"}), 401

    payload = request.get_json(silent=True) or {}
    reason = payload.get("reason") or payload.get("cancellation_reason") or "Cancelled by user"

    try:
        order = Order.query.get(order_id)
        if not order:
            return jsonify({"success": False, "message": "Order not found"}), 404

        owner_id = getattr(order, "user_id", None) or getattr(order, "customer_id", None)

        if owner_id is not None and int(owner_id) != int(user_id):
            try:
                u = User.query.get(user_id)
                if not (u and getattr(u, "is_admin", False)):
                    return jsonify({"success": False, "message": "Not authorized to cancel this order"}), 403
            except Exception:
                return jsonify({"success": False, "message": "Not authorized to cancel this order"}), 403

        current_status = (getattr(order, "order_status", None) or getattr(order, "status", None) or "").lower()
        if current_status in ("cancelled", "refunded"):
            return jsonify({"success": False, "message": "Order already cancelled/refunded"}), 400

        if any(s in current_status for s in ("delivered", "shipped")):
            return jsonify({"success": False, "message": "Order cannot be cancelled at this stage"}), 400

        if hasattr(order, "order_status"):
            order.order_status = "cancelled"
        elif hasattr(order, "status"):
            order.status = "cancelled"

        if hasattr(order, "cancelled_at"):
            order.cancelled_at = datetime.utcnow()
        else:
            try:
                setattr(order, "cancelled_at", datetime.utcnow())
            except Exception:
                pass

        if hasattr(order, "cancellation_reason"):
            order.cancellation_reason = reason
        else:
            try:
                setattr(order, "cancellation_reason", reason)
            except Exception:
                pass

        try:
            os_obj = OrderStatus(
                order_id=getattr(order, "order_id", None) or getattr(order, "id", None),
                status="cancelled",
                description=reason,
                timestamp=datetime.utcnow(),
                updated_by=user_id,
            )
            db.session.add(os_obj)
        except Exception:
            current_app.logger.debug("OrderStatus model/log not available or mismatch; skipping status log.")

        try:
            raw_items = getattr(order, "order_items", None) or getattr(order, "items", None) or []
            restored = []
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

                    current_stock = int(product.stock) if product.stock is not None else 0
                    product.stock = max(0, current_stock + qty)
                    db.session.add(product)

                    restored.append({"product_id": prod_id, "restored": qty, "new_stock": product.stock})
                except Exception:
                    current_app.logger.exception("Failed to restore stock for an order item; continuing.")
                    continue
            if restored:
                current_app.logger.info(f"Restored stock for cancelled order {order_id}: {restored}")
        except Exception:
            current_app.logger.exception("Failed while attempting to restore stock for cancelled order; continuing.")

        db.session.add(order)
        db.session.commit()

        notify_admin(
            title=f"Order #{getattr(order, 'order_number', getattr(order, 'id', order_id))} cancelled",
            message=f"Order #{getattr(order, 'order_number', getattr(order, 'id', order_id))} is cancelled by User {order.user_id}",
            type="order",
            link=f"/orders"
        )

        return (
            jsonify(
                {
                    "success": True,
                    "message": "Order cancelled and stock restored where applicable",
                    "order": {
                        "order_id": getattr(order, "order_id", None) or getattr(order, "id", None),
                        "order_status": getattr(order, "order_status", None) or getattr(order, "status", None),
                        "cancelled_at": getattr(order, "cancelled_at", None),
                        "cancellation_reason": getattr(order, "cancellation_reason", None),
                    },
                }
            ),
            200,
        )
    except SQLAlchemyError as e:
        current_app.logger.exception("DB error while cancelling order")
        try:
            db.session.rollback()
        except Exception:
            pass
        return jsonify({"success": False, "message": "Database error", "details": str(e)}), 500
    except Exception as e:
        current_app.logger.exception("Unexpected error while cancelling order")
        try:
            db.session.rollback()
        except Exception:
            pass
        return jsonify({"success": False, "message": "Server error", "details": str(e)}), 500


@orders_bp.post("/cart/bulk")
@jwt_required()
def bulk_add_to_cart():
    try:
        user_id_raw = get_jwt_identity()
        user_id = int(user_id_raw) if user_id_raw is not None else None
    except Exception:
        return jsonify({"success": False, "message": "Invalid token"}), 401

    payload = request.get_json(silent=True) or {}
    items = payload.get("items") or []
    if not isinstance(items, list) or not items:
        return jsonify({"success": False, "message": "No items provided"}), 400

    results = {"added": [], "updated": [], "failed": []}
    try:
        for it in items:
            pid = it.get("product_id") or it.get("productId") or it.get("id")
            qty = int(it.get("quantity") or it.get("qty") or 1)
            qty = max(1, qty)
            if not pid:
                results["failed"].append({"item": it, "reason": "missing product_id"})
                continue

            product = Product.query.get(pid)
            if not product:
                results["failed"].append({"item": it, "reason": "product not found"})
                continue

            try:
                existing = CartItem.query.filter_by(user_id=user_id, product_id=pid).first()
            except Exception:
                existing = None

            if existing:
                try:
                    existing.quantity = (existing.quantity or 0) + qty
                    existing.updated_at = datetime.utcnow()
                    db.session.add(existing)
                    results["updated"].append({"product_id": pid, "quantity": existing.quantity})
                except Exception as e:
                    current_app.logger.exception("Failed to update existing cart item")
                    results["failed"].append({"item": it, "reason": str(e)})
            else:
                try:
                    ci = CartItem(user_id=user_id, product_id=pid, quantity=qty)
                    db.session.add(ci)
                    results["added"].append({"product_id": pid, "quantity": qty})
                except Exception as e:
                    current_app.logger.exception("Failed to add cart item")
                    results["failed"].append({"item": it, "reason": str(e)})

        db.session.commit()
        return jsonify({"success": True, "results": results}), 201
    except SQLAlchemyError as e:
        current_app.logger.exception("DB error while bulk adding to cart")
        try:
            db.session.rollback()
        except Exception:
            pass
        return jsonify({"success": False, "message": "Database error", "details": str(e)}), 500
    except Exception as e:
        current_app.logger.exception("Unexpected error while bulk adding to cart")
        try:
            db.session.rollback()
        except Exception:
            pass
        return jsonify({"success": False, "message": "Server error", "details": str(e)}), 500


@orders_bp.post("/orders")
@jwt_required()
def create_order():
    try:
        user_id_raw = get_jwt_identity()
        user_id = int(user_id_raw) if user_id_raw is not None else None
    except Exception:
        return jsonify({"success": False, "message": "Invalid token"}), 401

    payload = request.get_json(silent=True) or {}
    raw_items = payload.get("items") or []
    shipping = payload.get("shipping") or {}
    payment = payload.get("payment") or {}
    totals = payload.get("totals") or {}

    if not raw_items:
        return jsonify({"success": False, "message": "No items provided"}), 400

    order_items = []
    subtotal = 0.0
    for idx, it in enumerate(raw_items):
        product_id = None
        if isinstance(it.get("product"), dict):
            product_id = it.get("product").get("product_id") or it.get("product").get("id")
        elif it.get("product") is not None:
            product_id = it.get("product")
        product_id = product_id or it.get("product_id") or it.get("productId") or it.get("id")

        if not product_id:
            return jsonify({"success": False, "message": f"Product ID missing in item index {idx}"}), 400

        product = Product.query.get(product_id)
        if not product:
            return jsonify({"success": False, "message": f"Product ID {product_id} not found"}), 404

        server_price = try_get_price_from_product(product)
        client_price = None
        try:
            client_price = float(it.get("price")) if it.get("price") is not None else None
        except Exception:
            client_price = None
        price = server_price or client_price or 0.0

        try:
            qty = int(it.get("quantity") or it.get("qty") or 1)
        except Exception:
            qty = 1
        qty = max(1, qty)

        line_total = float(price) * qty
        subtotal += line_total

        order_items.append(
            {
                "product": product,
                "product_id": product_id,
                "name": it.get("name") or getattr(product, "name", None) or getattr(product, "title", None) or "Item",
                "price": round(price, 2),
                "quantity": qty,
                "line_total": round(line_total, 2),
            }
        )

    delivery = float(totals.get("delivery", 0) or 0)
    tax = float(totals.get("tax", 0) or 0)
    discount = float(totals.get("discount", 0) or 0)
    total = subtotal + delivery + tax - discount

    try:
        new_order = Order(user_id=user_id)

        order_tbl = getattr(Order, "__table__", None)
        order_cols = [c.key for c in order_tbl.columns] if order_tbl is not None else []

        if "order_number" in order_cols:
            safe_set(new_order, "order_number", gen_order_number())

        safe_set(new_order, "subtotal", round(subtotal, 2))
        for fld in ("total_price", "total_amount", "total", "amount", "grand_total"):
            if fld in order_cols:
                safe_set(new_order, fld, round(total, 2))
                break

        safe_set(new_order, "shipping_cost", round(delivery, 2))
        safe_set(new_order, "tax_amount", round(tax, 2))
        safe_set(new_order, "discount_amount", round(discount, 2))
        safe_set(new_order, "payment_method", payment.get("method") or payment.get("paymentMethod"))
        if "order_date" in order_cols:
            safe_set(new_order, "order_date", datetime.utcnow())
        elif "created_at" in order_cols:
            safe_set(new_order, "created_at", datetime.utcnow())

        safe_set(new_order, "shipping_name", shipping.get("name"))
        safe_set(new_order, "shipping_address", shipping.get("address"))
        safe_set(new_order, "shipping_city", shipping.get("city"))
        safe_set(new_order, "shipping_state", shipping.get("state"))
        safe_set(new_order, "shipping_zip", shipping.get("zip"))
        safe_set(new_order, "name", shipping.get("name"))
        safe_set(new_order, "address", shipping.get("address"))
        safe_set(new_order, "city", shipping.get("city"))
        safe_set(new_order, "state", shipping.get("state"))
        safe_set(new_order, "zip", shipping.get("zip"))

        if "order_status" in order_cols:
            safe_set(new_order, "order_status", "created")
        else:
            safe_set(new_order, "status", "created")
        safe_set(new_order, "payment_status", "pending")

        db.session.add(new_order)
        db.session.flush()

        oi_tbl = getattr(OrderItem, "__table__", None)
        oi_cols = list(oi_tbl.columns) if oi_tbl is not None else []

        created_items = []
        new_order_pk = getattr(new_order, "order_id", None) or getattr(new_order, "id", None)
        for it in order_items:
            oi_kwargs = build_order_item_kwargs_from_columns(new_order_pk, oi_cols, it)
            try:
                order_item = OrderItem(**oi_kwargs)
            except TypeError:
                fallback = {
                    "order_id": oi_kwargs.get("order_id", new_order_pk),
                    "product_id": oi_kwargs.get("product_id", it.get("product_id")),
                    "quantity": oi_kwargs.get("quantity", it.get("quantity", 1)),
                }
                for pfield in ("price_at_purchase", "price", "unit_price", "product_price", "amount"):
                    if any(c.key == pfield for c in oi_cols):
                        fallback[pfield] = oi_kwargs.get(pfield, round(it.get("price", 0), 2))
                        break
                order_item = OrderItem(**{k: v for k, v in fallback.items() if v is not None})

            db.session.add(order_item)
            created_items.append(order_item)
            try:
                product = it["product"]
                qty = it["quantity"]
                if hasattr(product, "stock") and product.stock is not None:
                    product.stock = int(product.stock) - int(qty)
                    if product.stock <= 10:
                        notify_admin(
                            title="Low Stock Alert",
                            message=f"{product.name} stock dropped to {product.stock}.",
                            type="inventory",
                            link="/inventory"
                        )
                    db.session.add(product)
            except Exception:
                current_app.logger.exception("Failed to decrement product stock for item; continuing.")

        try:
            pmethod = payment.get("method") or payment.get("paymentMethod") or getattr(new_order, "payment_method", None)
            pmethod_norm = _normalize_method(pmethod)
            pay_status = "pending"

            pay = Payment(
                order_id=new_order_pk,
                method=pmethod_norm or "unknown",
                amount=round(total, 2),
                status=pay_status,
                transaction_id=str(uuid.uuid4()),
                gateway=payment.get("gateway") or "app",
                gateway_response=payment.get("gateway_response") or "{}",
                user_id=user_id
            )
            db.session.add(pay)
        except Exception:
            current_app.logger.exception("Failed to create payment record for order (non-fatal)")

        db.session.commit()

        notify_admin(
            title=f"New Order Received",
            message=f"Order #{getattr(new_order, 'order_number', getattr(new_order, 'id', new_order_pk))} has been created by User {new_order.user_id}",
            type="order",
            link=f"/orders"
        )

    except SQLAlchemyError as e:
        current_app.logger.exception("Unexpected error during order creation (SQLAlchemy)")
        try:
            db.session.rollback()
        except Exception:
            pass
        return jsonify({"success": False, "message": "Unable to create order", "details": str(e)}), 500
    except Exception as e:
        current_app.logger.exception("Unexpected error during order creation")
        try:
            db.session.rollback()
        except Exception:
            pass
        return jsonify({"success": False, "message": "Unexpected server error", "details": str(e)}), 500

    response_items = []
    for oi in created_items:
        price_val = None
        for cand in ("price_at_purchase", "price", "unit_price", "product_price", "amount"):
            price_val = getattr(oi, cand, None)
            if price_val is not None:
                break
        response_items.append(
            {
                "id": getattr(oi, "order_item_id", None) or getattr(oi, "id", None),
                "product_id": getattr(oi, "product_id", None),
                "name": getattr(oi, "product_name", None) or getattr(oi, "name", None) or getattr(oi, "title", None),
                "price": float(price_val or 0),
                "quantity": int(getattr(oi, "quantity", 1) or 1),
            }
        )

    saved_total = None
    for cand in ("total_price", "total_amount", "total", "amount", "grand_total"):
        saved_total = getattr(new_order, cand, None)
        if saved_total is not None:
            break

    top_order_id = getattr(new_order, "order_id", None) or getattr(new_order, "id", None)
    top_order_number = getattr(new_order, "order_number", None)

    return jsonify(
        {
            "success": True,
            "message": "Order created",
            "order_id": top_order_id,
            "order_number": top_order_number,
            "order": {
                "order_id": top_order_id,
                "status": getattr(new_order, "order_status", None) or getattr(new_order, "status", None),
                "total": float(saved_total or total),
                "items": response_items,
            },
        }
    ), 201


@orders_bp.post("/orders/<int:order_id>/confirm")
@jwt_required()
def confirm_order(order_id):
    """
    Confirm an order (e.g. after payment success). For COD, marking paid requires admin override.
    """
    try:
        user_id_raw = get_jwt_identity()
        user_id = int(user_id_raw) if user_id_raw is not None else None
    except Exception:
        return jsonify({"success": False, "message": "Invalid token"}), 401

    payload = request.get_json(silent=True) or {}
    try:
        order = Order.query.get(order_id)
        if not order:
            return jsonify({"success": False, "message": "Order not found"}), 404

        owner_id = getattr(order, "user_id", None) or getattr(order, "customer_id", None)
        if owner_id is not None and int(owner_id) != int(user_id):
            try:
                u = User.query.get(user_id)
                if not (u and getattr(u, "is_admin", False)):
                    return jsonify({"success": False, "message": "Not authorized to confirm this order"}), 403
            except Exception:
                return jsonify({"success": False, "message": "Not authorized to confirm this order"}), 403

        current_status = (getattr(order, "order_status", None) or getattr(order, "status", None) or "").lower()
        if current_status in ("processing", "delivered", "shipped", "cancelled", "refunded"):
            return jsonify({"success": False, "message": f"Order cannot be confirmed from status '{current_status}'"}), 400

       
        allow_cod_mark_paid = payload.get("allow_cod_mark_paid") in (True, "true", "1")

        caller_is_admin = False
        try:
            caller = User.query.get(user_id)
            caller_is_admin = bool(getattr(caller, "is_admin", False))
        except Exception:
            caller_is_admin = False

        if payload.get("force_mark_paid"):
            if _is_cod_method(getattr(order, "payment_method", None)):
                if not (allow_cod_mark_paid and caller_is_admin):
                    return jsonify({"success": False, "message": "Cannot mark COD order as paid from user flow — admin override required."}), 403
            safe_set(order, "payment_status", "paid")
        if payload.get("payment_status") and str(payload.get("payment_status")).lower() == "paid":
            if _is_cod_method(getattr(order, "payment_method", None)):
                if not (allow_cod_mark_paid and caller_is_admin):
                    return jsonify({"success": False, "message": "Cannot set COD order payment_status to paid from user flow — admin override required."}), 403
            safe_set(order, "payment_status", "paid")


        should_set_processing = False
        if getattr(order, "payment_status", None) and str(getattr(order, "payment_status")).lower() == "paid":
            should_set_processing = True
        if payload.get("force_processing") in (True, "true", "1"):
            should_set_processing = True

        if should_set_processing:
            if hasattr(order, "order_status"):
                order.order_status = "Processing"
            else:
                order.status = "Processing"

        try:
            os_obj = OrderStatus(
                order_id=getattr(order, "order_id", None) or getattr(order, "id", None),
                status="processing" if should_set_processing else "confirmed",
                description=payload.get("note") or "Order confirmed",
                timestamp=datetime.utcnow(),
                updated_by=user_id,
            )
            db.session.add(os_obj)
        except Exception:
            current_app.logger.debug("OrderStatus model/log not available or mismatch; skipping status log.")

        should_clear = False
        if getattr(order, "payment_status", None) and str(getattr(order, "payment_status")).lower() == "paid":
            should_clear = True
        if payload.get("force_clear") in (True, "true", "1"):
            should_clear = True

        try:
            if should_clear:
                if CartItem is not None:
                    uid = owner_id or user_id
                    CartItem.query.filter_by(user_id=uid).delete(synchronize_session=False)
        except Exception:
            current_app.logger.exception("Failed to clear cart items after confirm; continuing.")

        db.session.add(order)
        db.session.commit()

        notify_admin(
            title=f"Order #{getattr(order, 'order_number', getattr(order, 'id', order_id))} confirmed",
            message=f"Order #{getattr(order, 'order_number', getattr(order, 'id', order_id))} has been confirmed by User {order.user_id}",
            type="order",
            link=f"/orders"
        )

        response = {
            "order_id": getattr(order, "order_id", None) or getattr(order, "id", None),
            "status": getattr(order, "order_status", None) or getattr(order, "status", None),
            "payment_status": getattr(order, "payment_status", None),
        }
        return jsonify({"success": True, "message": "Order confirmed", "order": response}), 200

    except SQLAlchemyError as e:
        current_app.logger.exception("DB error while confirming order")
        try:
            db.session.rollback()
        except Exception:
            pass
        return jsonify({"success": False, "message": "Database error", "details": str(e)}), 500
    except Exception as e:
        current_app.logger.exception("Unexpected error while confirming order")
        try:
            db.session.rollback()
        except Exception:
            pass
        return jsonify({"success": False, "message": "Server error", "details": str(e)}), 500
