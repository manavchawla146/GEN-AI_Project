from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import (
    db, Product, CartItem, PromoCode, Order, OrderItem, Payment
)
from datetime import datetime
from user_backend.apis.notifications import notify_admin
import json

cart_api_bp = Blueprint("cart_api_bp", __name__)

def serialize_cart_item(ci: CartItem):
    prod = None
    try:
        prod = ci.product or Product.query.get(ci.product_id)
    except Exception:
        prod = None

    if prod:
        stock = prod.stock if prod.stock is not None else 0
        try:
            current_price = prod.current_price if hasattr(prod, "current_price") else (prod.discount_price if prod.discount_price and prod.discount_price < prod.price else prod.price)
        except Exception:
            current_price = prod.discount_price if prod.discount_price and prod.discount_price < (prod.price or 0) else prod.price or 0
        price = float(current_price or 0)
        product_snapshot = {
            "product_id": prod.product_id,
            "name": prod.name,
            "main_image_url": prod.main_image_url,
            "price": float(prod.price or 0),
            "discount_price": float(prod.discount_price or 0) if prod.discount_price is not None else None,
            "current_price": price,
            "stock": stock,
        }
    else:
        price = 0.0
        stock = 0
        product_snapshot = None

    qty = int(ci.quantity or 0)
    subtotal = round(price * qty, 2)

    return {
        "cart_id": ci.cart_id,
        "cartId": ci.cart_id,
        "product_id": ci.product_id,
        "productId": ci.product_id,
        "quantity": qty,
        "qty": qty,
        "price": price,
        "name": prod.name if prod else None,
        "image": prod.main_image_url if prod else None,
        "subtotal": subtotal,
        "product": product_snapshot,
        "stock": stock,
        "added_at": getattr(ci, "added_at", None).isoformat() if getattr(ci, "added_at", None) else None
    }

def cart_item_dict(ci: CartItem):
    s = serialize_cart_item(ci)
    return {
        "cartId": s["cartId"],
        "productId": s["productId"],
        "name": s["name"],
        "image": s["image"],
        "price": s["price"],
        "quantity": s["quantity"],
        "subtotal": s["subtotal"],
        "stock": s["stock"],
        "product": s["product"],
    }

def _get_settings_from_db():
    DEFAULT_SHIPPING_FEE = 49.0
    result = {"shipping_fee": DEFAULT_SHIPPING_FEE, "exempted_pincodes": set()}

    try:
        SettingsModel = None
        try:
            from models import Settings as SettingsModel
        except Exception:
            try:
                from models import AppSetting as SettingsModel
            except Exception:
                SettingsModel = None

        if not SettingsModel:
            return result

        rows = db.session.query(SettingsModel).all()
        for r in rows:
            key = getattr(r, "setting_key", None) or getattr(r, "setting_name", None) or getattr(r, "key", None)
            val = getattr(r, "setting_value", None) or getattr(r, "value", None)
            if not key or val is None:
                continue
            k = str(key).strip().lower()
            if k in ("delivery_charges", "delivery_charge", "shipping", "shipping_charges"):
                parsed = None
                try:
                    parsed = json.loads(val) if isinstance(val, str) else val
                except Exception:
                    parsed = val
                if isinstance(parsed, dict):
                    if parsed.get("normal") is not None:
                        try:
                            result["shipping_fee"] = float(parsed.get("normal") or DEFAULT_SHIPPING_FEE)
                        except Exception:
                            result["shipping_fee"] = DEFAULT_SHIPPING_FEE
                    elif parsed.get("shipping_fee") is not None:
                        try:
                            result["shipping_fee"] = float(parsed.get("shipping_fee") or DEFAULT_SHIPPING_FEE)
                        except Exception:
                            result["shipping_fee"] = DEFAULT_SHIPPING_FEE
                    else:
                        for v in parsed.values():
                            try:
                                result["shipping_fee"] = float(v)
                                break
                            except Exception:
                                continue
                else:
                    try:
                        result["shipping_fee"] = float(parsed)
                    except Exception:
                        pass
            elif k in ("exempted_pincodes", "exempt_pincodes", "exempted_areas", "exempted_pins"):
                parsed = None
                try:
                    parsed = json.loads(val) if isinstance(val, str) else val
                except Exception:
                    parsed = val
                pins = []
                if isinstance(parsed, list):
                    pins = parsed
                elif isinstance(parsed, str):
                    pins = [p.strip() for p in parsed.split(",") if p.strip()]
                elif parsed is not None:
                    pins = [parsed]
                pins_norm = set()
                for p in pins:
                    try:
                        if p is None:
                            continue
                        pins_norm.add(str(p).strip())
                    except Exception:
                        continue
                if pins_norm:
                    result["exempted_pincodes"].update(pins_norm)
        return result
    except Exception:
        try:
            current_app.logger.exception("Failed to read settings from DB; using defaults.")
        except Exception:
            pass
        return result

@cart_api_bp.get("/api/cart")
@jwt_required()
def get_cart():
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except Exception:
        user_id = identity

    items = CartItem.query.filter_by(user_id=user_id).all()
    serialized = [serialize_cart_item(it) for it in items]
    total = round(sum(it["subtotal"] for it in serialized), 2)
    return jsonify({"items": serialized, "total": total, "count": len(serialized)}), 200

@cart_api_bp.post("/api/cart/add")
@jwt_required()
def add_to_cart():
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except Exception:
        user_id = identity

    body = request.get_json() or {}
    product_id = body.get("product_id")
    try:
        req_qty = int(body.get("quantity", 1))
    except Exception:
        req_qty = 1
    req_qty = max(1, req_qty)

    if not product_id:
        return jsonify({"success": False, "message": "product_id required"}), 400

    prod = Product.query.get(product_id)
    if not prod or not getattr(prod, "is_active", True):
        return jsonify({"success": False, "message": "Product not available"}), 404

    stock = int(prod.stock) if prod.stock is not None else 0
    if stock <= 0:
        return jsonify({"success": False, "message": "Product out of stock", "available": 0}), 400

    try:
        ci = CartItem.query.filter_by(user_id=user_id, product_id=product_id).first()
        if ci:
            desired = ci.quantity + req_qty
            final_qty = min(desired, stock)
            added_qty = final_qty - ci.quantity
            if added_qty <= 0:
                return jsonify({
                    "success": False,
                    "message": "Cannot add more than available stock",
                    "added_quantity": 0,
                    "final_quantity": ci.quantity,
                    "cart_item": serialize_cart_item(ci)
                }), 400
            ci.quantity = final_qty
            db.session.add(ci)
        else:
            final_qty = min(req_qty, stock)
            added_qty = final_qty
            ci = CartItem(user_id=user_id, product_id=product_id, quantity=final_qty)
            db.session.add(ci)

        db.session.commit()

        return jsonify({
            "success": True,
            "message": "Added to cart",
            "added_quantity": added_qty,
            "final_quantity": ci.quantity,
            "cart_item": serialize_cart_item(ci)
        }), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "message": "Failed to add to cart", "error": str(e)}), 500

@cart_api_bp.patch("/api/cart/<int:cart_id>")
@jwt_required()
def update_cart_item(cart_id: int):
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except Exception:
        user_id = identity

    body = request.get_json() or {}
    try:
        new_qty = int(body.get("quantity", 1))
    except Exception:
        new_qty = 1
    new_qty = max(1, new_qty)

    ci = CartItem.query.filter_by(cart_id=cart_id, user_id=user_id).first()
    if not ci:
        return jsonify({"success": False, "message": "Cart item not found"}), 404

    prod = Product.query.get(ci.product_id)
    if not prod:
        try:
            db.session.delete(ci)
            db.session.commit()
        except Exception:
            db.session.rollback()
        return jsonify({"success": False, "message": "Product removed from catalog", "removed": True}), 200

    stock = int(prod.stock) if prod.stock is not None else 0
    if stock <= 0:
        try:
            db.session.delete(ci)
            db.session.commit()
        except Exception:
            db.session.rollback()
        return jsonify({"success": False, "message": "Product out of stock, removed from cart", "removed": True}), 200

    final_qty = min(new_qty, stock)
    ci.quantity = final_qty
    try:
        db.session.add(ci)
        db.session.commit()
        return jsonify({"success": True, "item": serialize_cart_item(ci), "quantity": final_qty}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "message": "Failed to update cart", "error": str(e)}), 500

@cart_api_bp.delete("/api/cart/<int:cart_id>")
@jwt_required()
def remove_cart_item(cart_id: int):
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except Exception:
        user_id = identity

    ci = CartItem.query.filter_by(cart_id=cart_id, user_id=user_id).first()
    if not ci:
        return jsonify({"success": False, "message": "Cart item not found"}), 404

    try:
        db.session.delete(ci)
        db.session.commit()
        return jsonify({"success": True, "message": "Removed"}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "message": "Failed to remove item", "error": str(e)}), 500

@cart_api_bp.post("/api/cart/reconcile")
@jwt_required()
def reconcile_cart():
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except Exception:
        user_id = identity

    adjusted = []
    removed = []
    try:
        items = CartItem.query.filter_by(user_id=user_id).all()
        for it in items:
            prod = Product.query.get(it.product_id)
            if not prod:
                removed.append({"product_id": it.product_id, "old_qty": it.quantity})
                db.session.delete(it)
                continue

            stock = int(prod.stock) if prod.stock is not None else 0
            if stock <= 0:
                removed.append({"product_id": it.product_id, "old_qty": it.quantity})
                db.session.delete(it)
            elif it.quantity > stock:
                adjusted.append({"product_id": it.product_id, "old_qty": it.quantity, "new_qty": stock})
                it.quantity = stock
                db.session.add(it)
        db.session.commit()

        cart_count = CartItem.query.filter_by(user_id=user_id).count()
        return jsonify({"adjusted": adjusted, "removed": removed, "cart_count": cart_count}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({"message": "Failed to reconcile cart", "error": str(e)}), 500

@cart_api_bp.get("/api/promos")
def list_active_promos():
    now = datetime.utcnow()
    promos = PromoCode.query.filter(
        PromoCode.active == True,
        PromoCode.valid_from <= now,
        PromoCode.valid_until >= now
    ).order_by(PromoCode.created_at.desc()).all()
    valid_promos = []
    for p in promos:
        if p.max_uses is None or p.used_count < p.max_uses:
            valid_promos.append({
                "promo_id": p.promo_id,
                "code": p.code,
                "name": p.name,
                "description": p.description,
                "discount_type": p.discount_type,
                "discount_value": p.discount_value,
                "min_order_value": p.min_order_value,
                "max_discount_amount": p.max_discount_amount,
                "valid_until": p.valid_until.isoformat(),
            })
    return jsonify({"promos": valid_promos}), 200

@cart_api_bp.post("/api/promos/validate")
@jwt_required()
def validate_promo_code():
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except Exception:
        user_id = identity

    data = request.get_json() or {}
    promo_code = data.get("code", "").strip().upper()
    cart_total = float(data.get("cart_total", 0))

    if not promo_code:
        return jsonify({"valid": False, "message": "Promo code is required"}), 400

    promo = PromoCode.query.filter_by(code=promo_code).first()
    if not promo:
        return jsonify({"valid": False, "message": "Invalid promo code"}), 404

    if not promo.active:
        return jsonify({"valid": False, "message": "This promo code is not active"}), 400

    now = datetime.utcnow()
    if now < promo.valid_from:
        return jsonify({"valid": False, "message": "This promo code is not yet valid"}), 400
    if now > promo.valid_until:
        return jsonify({"valid": False, "message": "This promo code has expired"}), 400

    if promo.max_uses is not None and promo.used_count >= promo.max_uses:
        return jsonify({"valid": False, "message": "This promo code has reached its usage limit"}), 400

    if cart_total < promo.min_order_value:
        return jsonify({
            "valid": False,
            "message": f"Minimum order value of ₹{promo.min_order_value} required"
        }), 400

    if promo.max_uses_per_user:
        user_orders_with_promo = Order.query.filter_by(
            user_id=user_id,
            promo_code_id=promo.promo_id
        ).count()
        if user_orders_with_promo >= promo.max_uses_per_user:
            return jsonify({
                "valid": False,
                "message": "You have already used this promo code the maximum number of times"
            }), 400

    discount_amount = promo.calculate_discount(cart_total)

    return jsonify({
        "valid": True,
        "promo_id": promo.promo_id,
        "code": promo.code,
        "name": promo.name,
        "description": promo.description,
        "discount_type": promo.discount_type,
        "discount_value": promo.discount_value,
        "discount_amount": round(discount_amount, 2),
        "min_order_value": promo.min_order_value,
        "max_discount_amount": promo.max_discount_amount,
    }), 200

@cart_api_bp.post("/api/orders")
@jwt_required()
def create_order():
    """
    Server-side authoritative flow:
      - Reconcile cart
      - Load cart items
      - Compute subtotal
      - Validate promo (if provided)
      - Compute shipping
      - Create Order + OrderItems, Payment
      - Decrement product stock ONLY for COD
      - Clear cart ONLY if order is final (COD). For card/UPI keep cart until payment.confirm success.
    """
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except Exception:
        user_id = identity

    body = request.get_json() or {}
    shipping = body.get("shipping") or {}
    payment_info = body.get("payment") or {}
    client_totals = body.get("totals") or {}
    promo_code_text = (body.get("promo_code") or body.get("promoCode") or "").strip().upper()

    try:
        items = CartItem.query.filter_by(user_id=user_id).all()
        adjusted = []
        removed = []
        for it in items:
            prod = Product.query.get(it.product_id)
            if not prod:
                removed.append(it.product_id)
                db.session.delete(it)
                continue
            stock = int(prod.stock) if prod.stock is not None else 0
            if stock <= 0:
                removed.append(it.product_id)
                db.session.delete(it)
            elif it.quantity > stock:
                adjusted.append({"product_id": it.product_id, "old_qty": it.quantity, "new_qty": stock})
                it.quantity = stock
                db.session.add(it)
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "message": "Failed to reconcile cart before order", "error": str(e)}), 500

    items = CartItem.query.filter_by(user_id=user_id).all()
    if not items:
        return jsonify({"success": False, "message": "Cart is empty"}), 400

    subtotal = 0.0
    line_items = []
    for it in items:
        prod = Product.query.get(it.product_id)
        if not prod:
            continue
        price = float(prod.current_price if hasattr(prod, "current_price") else (prod.discount_price if prod.discount_price and prod.discount_price < prod.price else prod.price or 0))
        qty = int(it.quantity or 0)
        if qty <= 0:
            continue
        if prod.stock is None or prod.stock < qty:
            return jsonify({"success": False, "message": f"Not enough stock for product {prod.name}"}), 400
        line_total = round(price * qty, 2)
        subtotal += line_total
        line_items.append({"product": prod, "price": price, "qty": qty, "line_total": line_total})

    subtotal = round(subtotal, 2)

    discount_amount = 0.0
    applied_promo = None
    if promo_code_text:
        promo = PromoCode.query.filter_by(code=promo_code_text).first()
        if not promo:
            return jsonify({"success": False, "message": "Invalid promo code"}), 400
        now = datetime.utcnow()
        if not promo.active or now < promo.valid_from or now > promo.valid_until:
            return jsonify({"success": False, "message": "Promo not valid"}), 400
        if promo.max_uses is not None and promo.used_count >= promo.max_uses:
            return jsonify({"success": False, "message": "Promo has reached usage limit"}), 400
        if subtotal < promo.min_order_value:
            return jsonify({"success": False, "message": f"Minimum order value ₹{promo.min_order_value} required for this promo"}), 400
        if promo.max_uses_per_user:
            user_orders_with_promo = Order.query.filter_by(user_id=user_id, promo_code_id=promo.promo_id).count()
            if user_orders_with_promo >= promo.max_uses_per_user:
                return jsonify({"success": False, "message": "You have already used this promo code the maximum number of times"}), 400

        discount_amount = promo.calculate_discount(subtotal)
        discount_amount = round(discount_amount, 2)
        applied_promo = promo

    FREE_DELIVERY_MIN = 499.0
    settings = _get_settings_from_db()
    shipping_fee = float(settings.get("shipping_fee", 49.0))
    exempted_set = settings.get("exempted_pincodes", set())

    user_pincode = None
    try:
        pin = shipping.get("zip") or shipping.get("pincode") or shipping.get("postal_code") or shipping.get("postal") or shipping.get("pin") or shipping.get("zip_code")
        if not pin:
            pin = shipping.get("zip_code") or shipping.get("zip") or shipping.get("postalCode")
        if pin:
            user_pincode = str(pin).strip()
        else:
            try:
                from models import User
                u = User.query.get(user_id)
                if u:
                    up = getattr(u, "pincode", None) or getattr(u, "zip", None) or getattr(u, "postal_code", None) or getattr(u, "postal", None)
                    if up:
                        user_pincode = str(up).strip()
            except Exception:
                user_pincode = None
    except Exception:
        user_pincode = None

    try:
        exempted_norm = set(str(x).strip() for x in (exempted_set or set()) if x is not None)
    except Exception:
        exempted_norm = set()

    try:
        is_exempt = False
        if user_pincode:
            is_exempt = user_pincode in exempted_norm
        if subtotal >= FREE_DELIVERY_MIN or is_exempt:
            shipping_cost = 0.0
        else:
            shipping_cost = float(shipping_fee)
    except Exception:
        shipping_cost = 0.0 if subtotal >= FREE_DELIVERY_MIN else float(shipping_fee)

    total = round(subtotal - (discount_amount or 0.0) + shipping_cost, 2)

    try:
        order_number = f"ORD{int(datetime.utcnow().timestamp())}{user_id}"

        order = Order(
            order_number=order_number,
            user_id=user_id,
            order_date=datetime.utcnow(),
            subtotal=subtotal,
            discount_amount=discount_amount,
            shipping_cost=shipping_cost,
            tax_amount=0.0,
            total_price=total,
            payment_method=payment_info.get("method", "card"),
            payment_status="pending",
            order_status="pending",
            notes=None,
            promo_code_id=applied_promo.promo_id if applied_promo else None
        )

        db.session.add(order)
        db.session.flush()

        # detect COD up-front
        method_lower = (payment_info.get("method") or "").strip().lower()
        is_cod = False
        if method_lower in ("cod", "cash_on_delivery", "cash-on-delivery", "cashondelivery", "cod_cash"):
            is_cod = True
        if "cod" in method_lower or "cash" in method_lower:
            is_cod = True

        for li in line_items:
            prod = li["product"]
            qty = li["qty"]
            oi = OrderItem(
                order_id=order.order_id,
                product_id=prod.product_id,
                product_name=prod.name,
                quantity=qty,
                price_at_purchase=li["price"],
                discount_at_purchase=0.0,
                total_price=li["line_total"]
            )
            db.session.add(oi)

            # decrement stock only for COD; online payment will be handled on payment success
            if is_cod:
                if prod.stock is None:
                    prod.stock = 0
                prod.stock = max(0, prod.stock - qty)
                db.session.add(prod)

                if prod.stock <= 10:
                    try:
                        notify_admin(
                            title="Low Stock Alert",
                            message=f"{prod.name} stock dropped to {prod.stock}.",
                            type="inventory",
                            link="/inventory"
                        )
                    except Exception:
                        current_app.logger.debug("Low stock notification failed")

        if applied_promo:
            applied_promo.used_count = (applied_promo.used_count or 0) + 1
            db.session.add(applied_promo)

        payment = Payment(
            order_id=order.order_id,
            method=payment_info.get("method", "card"),
            amount=total,
            status="pending",
            payment_date=datetime.utcnow(),
            transaction_id=None,
            gateway=None,
            gateway_response=None,
            user_id=user_id
        )
        db.session.add(payment)

        if is_cod:
            try:
                try:
                    order.order_status = "Processing"
                except Exception:
                    try:
                        setattr(order, "order_status", "Processing")
                    except Exception:
                        pass
                try:
                    order.payment_status = "pending"
                except Exception:
                    try:
                        setattr(order, "payment_status", "Pending")
                    except Exception:
                        pass

                try:
                    payment.status = "pending"
                except Exception:
                    try:
                        setattr(payment, "status", "pending")
                    except Exception:
                        pass

                try:
                    CartItem.query.filter_by(user_id=user_id).delete()
                except Exception:
                    current_app.logger.exception("Failed to clear cart for COD order (non-fatal)")

            except Exception:
                current_app.logger.exception("COD post-order actions failed; continuing.")

        db.session.commit()

        if is_cod:
            try:
                notify_admin(
                    title="New COD Order Received",
                    message=f"Order #{order.order_number} has been placed by User {order.user_id} (COD).",
                    type="order",
                    link=f"/orders"
                )
            except Exception:
                current_app.logger.exception("Failed to notify admin about COD order")

        return jsonify({
            "success": True,
            "message": "Order placed" + (" (COD - cart cleared)" if is_cod else " (payment pending)"),
            "order_id": order.order_id,
            "order_number": order.order_number,
            "total": total,
            "shipping_cost": shipping_cost,
            "shipping_applied": False if (subtotal >= FREE_DELIVERY_MIN or (user_pincode and user_pincode in exempted_norm)) else True,
            "user_pincode": user_pincode
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "message": "Failed to place order", "error": str(e)}), 500
