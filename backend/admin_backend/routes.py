import os
from flask import Blueprint, request, current_app
from flask_mail import Message
from auth import mail
from sqlalchemy import func, cast, String, extract, or_
from datetime import datetime
from sqlalchemy.exc import IntegrityError
from werkzeug.utils import secure_filename
from flask_jwt_extended import create_access_token, jwt_required, get_jwt, verify_jwt_in_request
from functools import wraps
from flask import jsonify, make_response
from datetime import timedelta, datetime as _dt, date
import traceback
from uuid import uuid4

import logging
import json

from models import db, User, Product, Category, Inventory, Order, OrderItem, OrderStatus, Shipment, PromoCode, FAQ, AppSetting, StockMovement, ProductAnalytic, DashboardReport, SearchQueryLog, Notification, Settings, PromotionSubscription

api_bp = Blueprint("api", __name__)
logging.debug("Admin API blueprint registered.")

@api_bp.after_request
def after_request(response):
    origin = request.headers.get('Origin', '')
    allowed_origins = [
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:57425",
        "https://editor.swagger.io"
    ]
    if origin and (origin in allowed_origins or 'localhost' in origin or '127.0.0.1' in origin):
        allow_origin = origin
    else:
        allow_origin = allowed_origins[0] if allowed_origins else '*'
    
    response.headers['Access-Control-Allow-Origin'] = allow_origin
    response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With'
    response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS, PATCH'
    response.headers['Access-Control-Allow-Credentials'] = 'true'
    return response

def admin_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if request.method == 'OPTIONS':
            origin = request.headers.get('Origin', '')
            allowed_origins = [
                "http://localhost:3000",
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:57425"
            ]
            if origin and (origin in allowed_origins or 'localhost' in origin or '127.0.0.1' in origin):
                allow_origin = origin
            else:
                allow_origin = allowed_origins[0] if allowed_origins else '*'
            
            response = make_response('', 200)
            response.headers['Access-Control-Allow-Origin'] = allow_origin
            response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With'
            response.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS, PATCH'
            response.headers['Access-Control-Allow-Credentials'] = 'true'
            response.headers['Access-Control-Max-Age'] = '3600'
            return response
        try:
            verify_jwt_in_request()
            claims = get_jwt()
            if not claims.get("is_admin"):
                return jsonify({"error": "Admin access required"}), 403
        except Exception as e:
            return jsonify({"error": "Authentication required"}), 401
        return fn(*args, **kwargs)
    return wrapper

def ok(data=None, status=200):
    if data is None:
        return {"ok": True}, status
    return {"result": data}, status


def parse_iso_datetime(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace('Z', '+00:00'))
    except Exception:
        return None

def _send_email_safe(recipients, subject, body):
    try:
        if not recipients:
            return
        if isinstance(recipients, str):
            recipients = [recipients]
        msg = Message(subject=subject, recipients=recipients, body=body)
        mail.send(msg)
    except Exception as e:
        current_app.logger.warning(f"Email send failed: {e}")

@api_bp.get("/users")
@admin_required
def list_users():
    users = User.query.filter_by(is_admin=False).order_by(User.date_joined.desc()).all()
    result = []
    for u in users:
        user_orders = Order.query.filter_by(user_id=u.user_id).all()
        non_cancelled_orders = [o for o in user_orders if o.order_status != 'cancelled']
        total_orders = len(user_orders)
        total_orders_avg =len(non_cancelled_orders)
        total_spends = sum(o.total_price for o in non_cancelled_orders)
        
        location = u.city or u.state or u.country or 'N/A'
        if u.city and u.state:
            location = f"{u.city}, {u.state}"
        elif u.state:
            location = u.state
        
        result.append({
            "user_id": u.user_id,
            "full_name": u.full_name,
            "email": u.email,
            "phone": u.phone,
            "is_admin": u.is_admin,
            "is_active": u.is_active,
            "date_joined": (u.date_joined.isoformat() + 'Z') if u.date_joined and u.date_joined.tzinfo is None else (u.date_joined.isoformat() if u.date_joined else None),
            "location": location,
            "total_orders": total_orders,
            "total_orders_avg": total_orders_avg,
            "total_spends": total_spends,
        })
    return ok(result)


@api_bp.get("/users/<int:user_id>")
@admin_required
def get_user(user_id):
    u = User.query.get_or_404(user_id)
    user_orders = Order.query.filter_by(user_id=u.user_id).all()
    total_orders = len(user_orders)
    total_spends = sum(o.total_price for o in user_orders if o.order_status != 'cancelled')
    
    location = u.city or u.state or u.country or 'N/A'
    if u.city and u.state:
        location = f"{u.city}, {u.state}"
    elif u.state:
        location = u.state
    
    return ok({
        "user_id": u.user_id,
        "full_name": u.full_name,
        "email": u.email,
        "phone": u.phone,
        "is_admin": u.is_admin,
        "is_active": u.is_active,
        "date_joined": (u.date_joined.isoformat() + 'Z') if u.date_joined and u.date_joined.tzinfo is None else (u.date_joined.isoformat() if u.date_joined else None),
        "location": location,
        "total_orders": total_orders,
        "total_spends": total_spends,
        "pincode": u.pincode,
        "gender": u.gender,
        "city": u.city,
        "state": u.state,
        "country": u.country,
    })

@api_bp.put("/users/<int:user_id>")
@admin_required
def update_user(user_id):
    body = request.get_json(force=True, silent=True) or {}
    u = User.query.get_or_404(user_id)
    
    if u.is_admin and body.get("is_active") is False:
        return jsonify({"error": "Cannot deactivate admin users"}), 400
    
    if "is_active" in body:
        new_status = bool(body["is_active"])
        current_status = bool(u.is_active)
        if new_status is False and current_status is True:
            pending_orders = Order.query.filter_by(
                user_id=user_id,
                order_status="Processing"
            ).count()
            if pending_orders > 0:
                return jsonify({"error": "Cannot block user with existing orders"}), 400

        u.is_active = new_status
    
    db.session.commit()
    return ok({"message": "User status updated successfully", "user_id": u.user_id, "is_active": u.is_active})

@api_bp.get("/categories")
@admin_required
def get_categories():
    cats = Category.query.order_by(Category.display_order.asc(), Category.name.asc()).all()
    return ok([
        {
            "category_id": c.category_id,
            "name": c.name,
            "slug": c.slug,
            "parent_id": c.parent_id,
            "is_active": c.is_active,
        }
        for c in cats
    ])


@api_bp.post("/categories")
@admin_required
def create_category():
    body = request.get_json(force=True, silent=True) or {}
    c = Category(
        name=body.get("name"),
        slug=body.get("slug"),
        description=body.get("description"),
        parent_id=body.get("parent_id"),
        display_order=body.get("display_order", 0),
        is_active=body.get("is_active", True),
    )
    db.session.add(c)
    db.session.commit()
    return ok({"message": "Created successfully", "category_id": c.category_id}, 201)


@api_bp.put("/categories/<int:category_id>")
@admin_required
def update_category(category_id):
    body = request.get_json(force=True, silent=True) or {}
    c = Category.query.get_or_404(category_id)
    for field in ["name", "slug", "description", "parent_id", "display_order", "is_active"]:
        if field in body:
            setattr(c, field, body[field])
    db.session.commit()
    return ok({"message": "Updated successfully", "category_id": c.category_id})

@api_bp.get("/products")
@admin_required
def list_products():
    sync_inventory()
    products = Product.query.order_by(Product.created_at.desc()).all()
    return ok([
        {
            "product_id": p.product_id,
            "name": p.name,
            "description": p.description,
            "sku": p.sku,
            "price": p.price,
            "discount_price": p.discount_price,
            "stock": p.stock,            
            "main_image_url": p.main_image_url,
            "tags": p.tags.split(",") if p.tags else [],
            "category_name": p.category_name,
            "category_id": p.category_id,
            "pet_type": p.pet_type,            
            "status": p.status,
            "is_active": p.is_active,
            "is_featured": p.is_featured,
            "created_at": p.created_at.isoformat(),
        }
        for p in products

    ])

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg"}

def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS

def _delete_uploaded_file_by_url(url_or_path: str):
    try:
        if not url_or_path:
            return
        target = url_or_path
        if "static/uploads/" in target:
            target = target.split("static/uploads/", 1)[1]
        target = secure_filename(target)
        admin_folder = current_app.config.get('ADMIN_UPLOAD_FOLDER') or os.path.join(current_app.root_path, 'static', 'uploads')
        user_folder = current_app.config.get('USER_UPLOAD_FOLDER') or os.path.join(current_app.root_path, 'user_backend', 'static', 'uploads')
        admin_path = os.path.join(admin_folder, target)
        user_path = os.path.join(user_folder, target)
        for candidate in (admin_path, user_path):
            try:
                if os.path.exists(candidate) and os.path.isfile(candidate):
                    os.remove(candidate)
                    break
            except Exception as e:
                current_app.logger.warning(f"Failed to delete uploaded file {candidate}: {e}")
    except Exception as e:
        current_app.logger.warning(f"Failed to resolve uploaded file for deletion: {e}")

@api_bp.post("/upload-product-image")
@admin_required
def upload_image():
    if 'image' not in request.files:
        return {"error": "No file found"}, 400

    file = request.files['image']
    old_url = request.form.get('old_url') or request.args.get('old_url')

    if file.filename == '':
        return {"error": "File name missing"}, 400

    if file and allowed_file(file.filename):
        original = secure_filename(file.filename)
        ext = f".{original.rsplit('.', 1)[1].lower()}" if "." in original else ""
        unique_name = f"prod_{_dt.utcnow().strftime('%Y%m%dT%H%M%S')}_{uuid4().hex}{ext}"
        upload_folder = current_app.config['ADMIN_UPLOAD_FOLDER']
        os.makedirs(upload_folder, exist_ok=True)
        file_path = os.path.join(upload_folder, unique_name)
        file.save(file_path)

        if old_url:
            _delete_uploaded_file_by_url(old_url)

        file_url = f"{request.url_root.rstrip('/')}/static/uploads/{unique_name}"
        return {"message": "Uploaded successfully", "url": file_url, "filename": unique_name}, 201
    return {"error": "Invalid file type"}, 400

@api_bp.post("/products")
@admin_required
def create_product():
    body = request.get_json(force=True, silent=True) or {}
    required = ["name", "sku", "price", "category_name", "pet_type"]
    missing = [f for f in required if not body.get(f)]
    if missing:
        return ({"error": f"Missing required fields: {', '.join(missing)}"}, 400)

    main_image_url = body.get("main_image_url") or "/paws.png"

    try:
        p = Product(
            name=body.get("name"),
            sku=body.get("sku"),
            description=body.get("description"),
            short_description=body.get("short_description"),
            price=body.get("price", 0),
            discount_price=body.get("discount_price"),
            stock=body.get("stock", 0),
            main_image_url=main_image_url,
            weight=body.get("weight"),
            dimensions=body.get("dimensions"),
            tags=",".join(body.get("tags")) if isinstance(body.get("tags"), list) else body.get("tags"),
            category_name=body.get("category_name") or "",
            pet_type=body.get("pet_type") or "general",
            uploader_id=body.get("uploader_id"),
            is_active=body.get("is_active", True),
            is_featured=body.get("is_featured", False),
            ingredients=body.get("ingredients"),
            features=body.get("features"),
            status=body.get("status", "active"),
            category_id=body.get("category_id"),
        )
        db.session.add(p)
        db.session.commit()
        return ok({"message": "Created successfully", "product_id": p.product_id}, 201)
    except IntegrityError as e:
        db.session.rollback()
        return ({"error": "SKU must be unique"}, 400)
    except Exception as e:
        db.session.rollback()
        return ({"error": str(e)}, 500)


@api_bp.put("/products/<int:product_id>")
@admin_required
def update_product(product_id):
    body = request.get_json(force=True, silent=True) or {}
    p = Product.query.get_or_404(product_id)
    updatable = [
        "name","sku","description","short_description","price","discount_price","stock",
        "main_image_url","weight","dimensions","tags","category_name","pet_type","uploader_id",
        "is_active","is_featured","ingredients","features","status","category_id"
    ]
    previous_image_url = p.main_image_url
    for field in updatable:
        if field in body:
            if field == "tags" and isinstance(body[field], list):
                setattr(p, field, ",".join(body[field]))
            else:
                setattr(p, field, body[field])

    if "status" in body:
        if body["status"] == "inactive":
            p.is_active = False
        elif body["status"] == "active":
            p.is_active = True

    try:
        if "main_image_url" in body:
            new_url = body.get("main_image_url")
            if new_url and previous_image_url and new_url != previous_image_url:
                if "static/uploads/" in previous_image_url:
                    _delete_uploaded_file_by_url(previous_image_url)
    except Exception as e:
        current_app.logger.warning(f"Failed to cleanup previous product image: {e}")
    db.session.commit()
    return ok({"message": "Updated successfully", "product_id": p.product_id})


@api_bp.delete("/products/<int:product_id>")
@admin_required
def delete_product(product_id):
    p = Product.query.get_or_404(product_id)
    for inv in p.inventory_items:
        db.session.delete(inv)
    db.session.delete(p)
    db.session.commit()
    return ok({"message": "Deleted successfully"})


@api_bp.get("/inventory")
@admin_required
def list_inventory():
    sync_inventory()
    items = Inventory.query.all()
    return ok([
        {
            "inventory_id": i.inventory_id,
            "product_id": i.product_id,
            "current_stock": i.current_stock,
            "reorder_level": i.reorder_level,
            "max_capacity": i.max_capacity,
            "stock_status": i.stock_status,
        }
        for i in items
    ])

def sync_inventory_from_orders():
    active_orders = Order.query.filter(Order.order_status != 'cancelled').all()
    
    product_quantities_sold = {}
    for order in active_orders:
        for item in order.order_items:
            product_id = item.product_id
            if product_id:
                if product_id not in product_quantities_sold:
                    product_quantities_sold[product_id] = 0
                product_quantities_sold[product_id] += item.quantity
    
    updated_count = 0
    all_products = Product.query.all()
    
    for product in all_products:
        total_ordered = product_quantities_sold.get(product.product_id, 0)
        
        
        inventory = Inventory.query.filter_by(product_id=product.product_id).first()
        if inventory:
            if inventory.current_stock != product.stock:
                old_stock = inventory.current_stock
                inventory.current_stock = product.stock
                inventory.update_stock_status()
                updated_count += 1
    
    if updated_count > 0:
        db.session.commit()

def sync_inventory():
    sync_inventory_from_orders()
    
    products = Product.query.all()
    
    created_count = 0
    updated_count = 0
    
    for product in products:
        inventory = Inventory.query.filter_by(product_id=product.product_id).first()
        if not inventory:
            inventory = Inventory(
                product_id=product.product_id,
                current_stock=product.stock,
                reorder_level=10,  
                max_capacity=100,  
                stock_status="in_stock" if product.stock > 10 else "low_stock" if product.stock > 0 else "out_of_stock"
            )
            db.session.add(inventory)
            created_count += 1
        else:
            if inventory.current_stock != product.stock:
                old_stock = inventory.current_stock
                inventory.current_stock = product.stock
                inventory.update_stock_status()
                updated_count += 1
    
    if created_count > 0 or updated_count > 0:
        db.session.commit()

@api_bp.post("/inventory/adjust")
@admin_required
def adjust_inventory():
    body = request.get_json(force=True, silent=True) or {}
    inventory_id = body.get("inventory_id")
    quantity_change = int(body.get("quantity_change", 0))
    reason = body.get("reason")
    user_id = body.get("user_id")

    inv = Inventory.query.get_or_404(inventory_id)
    inv.current_stock = (inv.current_stock or 0) + quantity_change
    inv.update_stock_status()

    movement = StockMovement(
        product_id=inv.product_id,
        inventory_id=inv.inventory_id,
        user_id=user_id,
        movement_type="adjust",
        quantity_change=quantity_change,
        reason=reason,
        created_at=datetime.utcnow(),
    )
    if inv.current_stock < 0:
        inv.current_stock = 0
    db.session.add(movement)
    try:
        if inv.stock_status in ("low_stock", "out_of_stock"):
            admin_user_id = user_id or (User.query.filter_by(is_admin=True).first().user_id if User.query.filter_by(is_admin=True).first() else None)
            if admin_user_id:
                product_obj = Product.query.get(inv.product_id)
                product_name = product_obj.name if product_obj else f"Product #{inv.product_id}"
                note = Notification(
                    user_id=admin_user_id,
                    type="inventory",
                    title="Inventory Alert",
                    message=f"{product_name} is now {inv.stock_status.replace('_', ' ')} (stock: {inv.current_stock})",
                    link="/inventory"
                )
                db.session.add(note)
            
    except Exception as e:
        current_app.logger.warning(f"Failed to create low stock notification: {e}")
    db.session.commit()
    return ok({"message": "Updated successfully", "inventory_id": inv.inventory_id, "current_stock": inv.current_stock, "stock_status": inv.stock_status})

@api_bp.post("/inventory/notify-subscribers")
@admin_required
def notify_inventory_subscribers():
    body = request.get_json(force=True, silent=True) or {}
    p_names = body.get("product_names") or []

    if not p_names:
        return jsonify({"error": "At least one product name is required"}), 400

    subs = PromotionSubscription.query.filter_by(is_active=True).all()
    if not subs:
        return ok({"sent": 0})

    product_lines = "\n".join(f"• {p}" for p in p_names)

    subject = "Stock Update - Pettry"
    message = f"""Dear Subscriber,

The following products have an updated stock status:

{product_lines}

Check them out on Pettry!

— Pettry"""
    _send_email_safe([s.email for s in subs], subject, message)
    return ok({"message": "Sent successfully", "sent to": len(subs), "products": p_names})


@api_bp.get("/orders")
@admin_required
def list_orders():
    sync_inventory()
    orders = Order.query.order_by(Order.order_date.desc()).all()
    return ok([
        {
            "order_id": o.order_id,
            "order_number": o.order_number,
            "user_id": o.user_id,
            "order_status": o.order_status,
            "payment_status": o.payment_status,
            "total_price": o.total_price,
            "order_date": o.order_date.isoformat(),
        }
        for o in orders
    ])


@api_bp.get("/orders/<int:order_id>")
@admin_required
def get_order(order_id):
    o = Order.query.get_or_404(order_id)
    return ok({
        "order_id": o.order_id,
        "order_number": o.order_number,
        "user_id": o.user_id,
        "status": o.order_status,
        "payment_status": o.payment_status,
        "subtotal": o.subtotal,
        "discount_amount": o.discount_amount or 0,
        "shipping_cost": o.shipping_cost or 0,
        "tax_amount": o.tax_amount or 0,
        "total_price": o.total_price,
        "cancellation_reason": o.cancellation_reason,
        "items": [
            {
                "order_item_id": i.order_item_id,
                "product_id": i.product_id,
                "product_name": i.product_name,
                "quantity": i.quantity,
                "price_at_purchase": i.price_at_purchase,
                "total_price": i.total_price,
            }
            for i in o.order_items
        ],
        "shipments": [
            {
                "shipment_id": s.shipment_id,
                "carrier": s.carrier,
                "tracking_number": s.tracking_number,
                "status": s.status,
                "shipped_at": s.shipped_at.isoformat() if s.shipped_at else None,
                "delivered_at": s.delivered_at.isoformat() if s.delivered_at else None,
            }
            for s in o.shipments
        ]
    })


@api_bp.post("/orders/<int:order_id>/status")
@admin_required
def update_order_status(order_id):
    body = request.get_json(force=True, silent=True) or {}
    status = body.get("status")
    description = body.get("description")
    updated_by = body.get("updated_by")
    cancellation_reason = body.get("cancellation_reason")

    o = Order.query.get_or_404(order_id)
    previous_status = o.order_status
    o.order_status = status or o.order_status
    
    if status and status.lower() == 'cancelled' and previous_status and previous_status.lower() != 'cancelled':
        for item in o.order_items:
            if item.product_id:
                product = Product.query.get(item.product_id)
                if product:
                    product.stock += item.quantity
                    
                    inventory = Inventory.query.filter_by(product_id=item.product_id).first()
                    if inventory:
                        inventory.current_stock += item.quantity
                        inventory.update_stock_status()
                        try:
                            if inventory.stock_status in ("low_stock", "out_of_stock"):
                                admin_user_id = updated_by or (User.query.filter_by(is_admin=True).first().user_id if User.query.filter_by(is_admin=True).first() else None)
                                if admin_user_id:
                                    note = Notification(
                                        user_id=admin_user_id,
                                        type="inventory",
                                        title="Inventory Alert",
                                        message=f"Product ID {inventory.product_id} is now {inventory.stock_status.replace('_', ' ')} (stock: {inventory.current_stock})",
                                        link="/inventory"
                                    )
                                    db.session.add(note)
                        except Exception as e:
                            current_app.logger.warning(f"Failed to create low stock notification on cancel: {e}")
                        
                        try:
                            stock_movement = StockMovement(
                                product_id=item.product_id,
                                inventory_id=inventory.inventory_id,
                                user_id=updated_by,
                                movement_type="return",
                                quantity_change=item.quantity,
                                reason=f"Order #{o.order_number} cancelled - stock restored",
                                reference_type="order",
                                reference_id=o.order_id,
                                created_at=datetime.utcnow()
                            )
                            db.session.add(stock_movement)
                        except Exception as e:
                            current_app.logger.warning(f"Could not create stock movement record: {e}")
                    else:
                        try:
                            inventory = Inventory(
                                product_id=item.product_id,
                                current_stock=product.stock,
                                reorder_level=10,
                                max_capacity=100,
                                stock_status="in_stock" if product.stock > 10 else "low_stock" if product.stock > 0 else "out_of_stock"
                            )
                            db.session.add(inventory)
                        except Exception as e:
                            current_app.logger.warning(f"Could not create inventory record: {e}")
        
        o.cancellation_reason = cancellation_reason or description or "Order cancelled by admin"
        o.cancelled_at = datetime.utcnow()
    elif status and status.lower() != 'cancelled' and previous_status and previous_status.lower() == 'cancelled':
        for item in o.order_items:
            if item.product_id:
                product = Product.query.get(item.product_id)
                if product and product.stock >= item.quantity:
                    product.stock -= item.quantity
                    
                    inventory = Inventory.query.filter_by(product_id=item.product_id).first()
                    if inventory:
                        inventory.current_stock -= item.quantity
                        if inventory.current_stock < 0:
                            inventory.current_stock = 0
                        inventory.update_stock_status()
                        try:
                            if inventory.stock_status in ("low_stock", "out_of_stock"):
                                admin_user_id = updated_by or (User.query.filter_by(is_admin=True).first().user_id if User.query.filter_by(is_admin=True).first() else None)
                                if admin_user_id:
                                    note = Notification(
                                        user_id=admin_user_id,
                                        type="inventory",
                                        title="Inventory Alert",
                                        message=f"Product ID {inventory.product_id} is now {inventory.stock_status.replace('_', ' ')} (stock: {inventory.current_stock})",
                                        link="/inventory"
                                    )
                                    db.session.add(note)
                        except Exception as e:
                            current_app.logger.warning(f"Failed to create low stock notification on reactivate: {e}")
                        
                        try:
                            stock_movement = StockMovement(
                                product_id=item.product_id,
                                inventory_id=inventory.inventory_id,
                                user_id=updated_by,
                                movement_type="out",
                                quantity_change=-item.quantity,
                                reason=f"Order #{o.order_number} reactivated",
                                reference_type="order",
                                reference_id=o.order_id,
                                created_at=datetime.utcnow()
                            )
                            db.session.add(stock_movement)
                        except Exception as e:
                            current_app.logger.warning(f"Could not create stock movement record: {e}")
        
        o.cancellation_reason = None
        o.cancelled_at = None

    if status == "completed" and (o.payment_method or "").lower() == "cod":
        o.payment_status = "paid"

    st = OrderStatus(order_id=o.order_id, status=status or o.order_status, description=description, updated_by=updated_by)
    db.session.add(st)
    db.session.commit()
    try:
        user = User.query.get(o.user_id)
        if user and user.email:
            subj = None
            body = None
            normalized = (o.order_status or "").lower()
            if normalized == "shipped":
                subj = f"Your order #{o.order_number} has been shipped"
                body = f"""Hello {user.full_name},

Good news! Your order #{o.order_number} has been shipped.
We will share tracking details soon.

Thank you for shopping with Pettry."""
            elif normalized == "cancelled":
                subj = f"Your order #{o.order_number} has been cancelled"
                body = f"""Hello {user.full_name},

Your order #{o.order_number} has been cancelled by admin.
Reason: {o.cancellation_reason or 'Not specified'}.

— Pettry Support"""
            elif normalized == "completed":
                subj = f"Your order #{o.order_number} is completed"
                body = f"""Hello {user.full_name},

Your order #{o.order_number} has been delivered and marked as completed.
We hope your pet enjoys the purchase! We'd love to hear your feedback.

— Pettry Team"""
            if subj and body:
                _send_email_safe(user.email, subj, body)
    except Exception as e:
        current_app.logger.warning(f"Failed to send order status email: {e}")
    return ok({"message": "Order status updated successfully and user notified through mail", "order_id": o.order_id, "order_status": o.order_status})


@api_bp.post("/orders/<int:order_id>/shipments")
@admin_required
def create_shipment(order_id):
    body = request.get_json(force=True, silent=True) or {}
    o = Order.query.get_or_404(order_id)
    shipment_status = body.get("status", "shipped") or "shipped"
    shipped_time = datetime.utcnow() if shipment_status == "shipped" else None
    s = Shipment(
        order_id=o.order_id,
        carrier=body.get("carrier"),
        tracking_number=body.get("tracking_number"),
        status=shipment_status,
        shipped_at=shipped_time,
        notes=body.get("notes"),
    )
    db.session.add(s)
    try:
        o.order_status = "shipped"
        st = OrderStatus(order_id=o.order_id, status="shipped", description="Shipment created - order marked as shipped")
        db.session.add(st)
    except Exception as e:
        current_app.logger.warning(f"Failed to append order status for shipment: {e}")
    db.session.commit()
    try:
        user = User.query.get(o.user_id)
        if user and user.email:
            product_list = ", ".join([
                f"{i.product_name} (x{i.quantity})"
                for i in o.order_items
            ]) if hasattr(o, "order_items") and o.order_items else ""

            subj = f"Your order #{o.order_number} has been shipped"
            body = f"""Hello {user.full_name},

Good news! Your order #{o.order_number} has been shipped.
Items: {product_list or 'Your items'}
Carrier: {s.carrier or 'N/A'}
Tracking: {s.tracking_number or 'N/A'}

— Pettry"""
            _send_email_safe(user.email, subj, body)
    except Exception as e:
        current_app.logger.warning(f"Failed to send order shipped email: {e}")
    return ok({"message": "Shipment details created successfully and user notified", "shipment_id": s.shipment_id, "order_status": o.order_status}, 201)

@api_bp.put("/shipments/<int:shipment_id>")
@admin_required
def update_shipment(shipment_id):
    body = request.get_json(force=True, silent=True) or {}
    s = Shipment.query.get_or_404(shipment_id)
    if "carrier" in body:
        s.carrier = body.get("carrier")
    if "tracking_number" in body:
        s.tracking_number = body.get("tracking_number")
    if "status" in body:
        s.status = "shipped"
        if not s.shipped_at:
            s.shipped_at = datetime.utcnow()
    if "notes" in body:
        s.notes = body.get("notes")
    try:
        o = Order.query.get(s.order_id)
        if o and o.order_status != "shipped":
            o.order_status = "shipped"
            st = OrderStatus(order_id=o.order_id, status="shipped", description="Shipment updated - order marked as shipped")
            db.session.add(st)
    except Exception as e:
        current_app.logger.warning(f"Failed to update order status when editing shipment: {e}")
    db.session.commit()
    try:
        user = User.query.get(o.user_id)
        if user and user.email:
            product_list = ", ".join([
                f"{i.product_name} (x{i.quantity})"
                for i in o.order_items
            ]) if hasattr(o, "order_items") and o.order_items else ""

            subj = f"Your order #{o.order_number} has been shipped"
            body = f"""Hello {user.full_name},

Good news! Your order #{o.order_number} has been shipped.
Items: {product_list or 'Your items'}
Carrier: {s.carrier or 'N/A'}
Tracking: {s.tracking_number or 'N/A'}

— Pettry"""
            _send_email_safe(user.email, subj, body)
    except Exception as e:
        current_app.logger.warning(f"Failed to send order shipped email: {e}")
    return ok({"message": "Shipment details updated successfully and user notified", "shipment_id": s.shipment_id})


@api_bp.get("/promos")
@admin_required
def list_promos():
    promos = PromoCode.query.order_by(PromoCode.created_at.desc()).all()
    return ok([
        {
            "promo_id": p.promo_id,
            "code": p.code,
            "name": p.name,
            "description": p.description,
            "discount_type": p.discount_type,
            "discount_value": p.discount_value,
            "min_order_value": p.min_order_value,
            "max_discount_amount": p.max_discount_amount,
            "valid_from": p.valid_from.date().isoformat() if p.valid_from else None,
            "valid_until": p.valid_until.date().isoformat() if p.valid_until else None,
            "max_uses": p.max_uses,
            "max_uses_per_user": p.max_uses_per_user,
            "used_count": p.used_count,
            "active": p.active,
            "created_at": p.created_at.isoformat(),
            "created_by": p.created_by,
        }
        for p in promos
    ])


@api_bp.post("/promos")
@admin_required
def create_promo():
    body = request.get_json(force=True, silent=True) or {}
    required = ["code", "discount_type", "discount_value"]
    missing = [f for f in required if body.get(f) in (None, "")]
    if missing:
        return ({"error": f"Missing required fields: {', '.join(missing)}"}, 400)
    if body.get("discount_type") not in ("percentage", "fixed"):
        return ({"error": "discount_type must be 'percentage' or 'fixed'"}, 400)
    try:
        now = datetime.utcnow().date()
        valid_from = parse_iso_datetime(body.get("valid_from")) or now
        parsed = parse_iso_datetime(body.get("valid_until"))
        valid_until = parsed.date() if parsed else (datetime.utcnow() + timedelta(days=60)).date()

        p = PromoCode(
            code=body.get("code"),
            name=body.get("name") or body.get("code"),
            description=body.get("description"),
            discount_type=body.get("discount_type"),
            discount_value=body.get("discount_value", 0),
            min_order_value=body.get("min_order_value", 0),
            max_discount_amount=body.get("max_discount_amount"),
            valid_from=valid_from,
            valid_until=valid_until,
            max_uses=body.get("max_uses"),
            max_uses_per_user=body.get("max_uses_per_user", 1),
            active=body.get("active", True),
            created_by=body.get("created_by"),
        )
        db.session.add(p)
        db.session.commit()
        try:
            subs = PromotionSubscription.query.filter_by(is_active=True).all()
            if subs:
                subject = f"New Promo: {p.code}"
                message = f"""Hello Pettry Subscriber,

We have a new promotion: {p.code} - {p.name or ''}
Details: {p.description or 'No description'}
Discount: {p.discount_value} ({p.discount_type})
Valid From: {p.valid_from.date()} To: {p.valid_until.date()}

Shop now at Pettry!
"""
                _send_email_safe([s.email for s in subs], subject, message)
        except Exception as e:
            current_app.logger.warning(f"Failed sending promo notifications: {e}")
        return ok({"message": "New Promo Code added successfully and subscribed users notified", "promo_id": p.promo_id}, 201)
    except IntegrityError:
        db.session.rollback()
        return ({"error": "Promo code must be unique"}, 400)
    except Exception as e:
        db.session.rollback()
        return ({"error": str(e)}, 500)

@api_bp.put("/promos/<int:promo_id>")
@admin_required
def update_promo(promo_id):
    body = request.get_json(force=True, silent=True) or {}
    p = PromoCode.query.get_or_404(promo_id)
    fields = [
        "code","name","description","discount_type","discount_value","min_order_value",
        "max_discount_amount","valid_from","valid_until","max_uses","max_uses_per_user","active"
    ]
    for f in fields:
        if f in body:
            if f in ("valid_from", "valid_until"):
                parsed = parse_iso_datetime(body[f])
                if parsed:
                    setattr(p, f, parsed.date())
            else:
                setattr(p, f, body[f])
    db.session.commit()
    if p.active :
        try:
            subs = PromotionSubscription.query.filter_by(is_active=True).all()
            if subs:
                subject = f"New Promo: {p.code}"
                message = f"""Hello Pettry Subscriber,

    We have a new promotion: {p.code} - {p.name or ''}
    Details: {p.description or 'No description'}
    Discount: {p.discount_value} ({p.discount_type})
    Valid From: {p.valid_from.date()} To: {p.valid_until.date()}

    Shop now at Pettry!
    """
                _send_email_safe([s.email for s in subs], subject, message)
        except Exception as e:
            current_app.logger.warning(f"Failed sending promo notifications: {e}")
    return ok({"message": "Promo Code updated successfully and subscribed users notified", "promo_id": p.promo_id})


@api_bp.delete("/promos/<int:promo_id>")
@admin_required
def delete_promo(promo_id):
    p = PromoCode.query.get_or_404(promo_id)
    db.session.delete(p)
    db.session.commit()
    return ok({"message": "Deleted successfully"})


@api_bp.get("/faqs")
@admin_required
def list_faqs():
    try:
        faqs = FAQ.query.order_by(FAQ.display_order.asc(), FAQ.created_at.desc()).all()
        return ok([
            {
                "faq_id": f.faq_id,
                "question": f.question,
                "answer": f.answer,
                "category": f.category,
                "display_order": f.display_order,
                "is_active": f.is_active,
                "created_at": f.created_at.isoformat(),
                "updated_at": f.updated_at.isoformat() if f.updated_at else None,
            }
            for f in faqs
        ])
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": f"Error fetching FAQs: {str(e)}"}), 500


@api_bp.post("/faqs")
@admin_required
def create_faq():
    body = request.get_json(force=True, silent=True) or {}
    required = ["question", "answer", "category"]
    missing = [f for f in required if not body.get(f)]
    if missing:
        return ({"error": f"Missing required fields: {', '.join(missing)}"}, 400)
    
    try:
        f = FAQ(
            question=body.get("question").strip(),
            answer=body.get("answer").strip(),
            category=",".join(body.get("category")) if isinstance(body.get("category"), list) else body.get("category"),
            display_order=body.get("display_order", 0),
            is_active=body.get("is_active", True),
        )
        db.session.add(f)
        db.session.commit()
        return ok({"message": "FAQ added successfully", "faq_id": f.faq_id}, 201)
    except Exception as e:
        db.session.rollback()
        return ({"error": str(e)}, 500)


@api_bp.put("/faqs/<int:faq_id>")
@admin_required
def update_faq(faq_id):
    body = request.get_json(force=True, silent=True) or {}
    f = FAQ.query.get_or_404(faq_id)
    for field in ["question", "answer", "display_order", "is_active", "category"]:
        if field in body:
            if field == "category" and isinstance(body[field], list):
                setattr(f, field, ",".join(body[field]))
            else:
                setattr(f, field, body[field])
    
    db.session.commit()
    return ok({"message": "FAQ updated successfully", "faq_id": f.faq_id})


@api_bp.delete("/faqs/<int:faq_id>")
@admin_required
def delete_faq(faq_id):
    f = FAQ.query.get_or_404(faq_id)
    db.session.delete(f)
    db.session.commit()
    return ok({"message": "Deleted successfully"})


@api_bp.get("/settings")
@admin_required
def list_settings():
    setting_name = request.args.get('setting_name')

    query = Settings.query
    if setting_name:
        query = query.filter_by(setting_name=setting_name)

    results = []
    for s in query.all():
        results.append({
            "id": s.id,
            "setting_name": s.setting_name,
            "setting_value": json.loads(s.setting_value) if s.setting_value else None
        })

    return jsonify(results), 200


@api_bp.post("/settings")
@admin_required
def create_setting():
    body = request.get_json(force=True, silent=True) or {}

    if not body.get("setting_name"):
        return jsonify({"error": "setting_name is required"}), 400
    
    value = body.get("setting_value", {})

    s = Settings(
        setting_name=body.get("setting_name"),
        setting_value=json.dumps(value)
    )

    db.session.add(s)
    db.session.commit()

    return jsonify({"message": "Applied successfully", "id": s.id}), 201


@api_bp.put("/settings/<int:setting_id>")
@admin_required
def update_setting(setting_id):
    body = request.get_json(force=True, silent=True) or {}
    s = Settings.query.get_or_404(setting_id)

    if "setting_name" in body:
        s.setting_name = body["setting_name"]

    if "setting_value" in body:
        s.setting_value = json.dumps(body["setting_value"])

    db.session.commit()
    return jsonify({"message": "Updated successfully", "id": s.id}), 200


@api_bp.delete("/settings/<int:setting_id>")
@admin_required
def delete_setting(setting_id):
    s = Settings.query.get_or_404(setting_id)
    db.session.delete(s)
    db.session.commit()
    return jsonify({"deleted": setting_id}), 200


@api_bp.get("/dashboard/summary")
@admin_required
def dashboard_summary():
    revenue = (
        db.session.query(func.coalesce(func.sum(Order.total_price), 0.0))
        .filter(Order.order_status.notin_(['cancelled', 'pending']))
        .scalar()
        or 0.0
    )
    orders_count = (
        db.session.query(func.count())
        .filter(Order.order_status.notin_(['cancelled', 'pending']))
        .scalar() 
        or 0
    )
    customers_count = (
        db.session.query(func.count(User.user_id))
        .filter(User.is_admin == False, User.is_active == True)
        .scalar()
        or 0
    )
    inventory_units = db.session.query(func.coalesce(func.sum(Product.stock), 0)).scalar() or 0

    def inr(n: float) -> str:
        return f"₹{int(n):,}"

    cards = [
        {
            "title": "Revenue",
            "value": inr(revenue),
        },
        {
            "title": "Orders",
            "value": str(orders_count),
        },
        {
            "title": "Customers",
            "value": str(customers_count),
        },
        {
            "title": "Inventory",
            "value": str(inventory_units),
        },
    ]
    return ok(cards)


@api_bp.get("/search")
@admin_required
def search_all():
    q = request.args.get("q", "").strip()
    entity = request.args.get("entity", "all").lower()
    
    results = {
        "products": [],
        "customers": [],
        "orders": [],
    }

    if not q:
        return ok(results)

    search_term = f"%{q}%"

    if entity in ["all", "customers"]:
        users = User.query.filter(
            or_(
                User.full_name.ilike(search_term),
                User.email.ilike(search_term)
            )
        ).filter_by(is_admin=False).order_by(User.date_joined.desc()).all()
        
        for u in users:
            order_data = Order.query.filter_by(user_id=u.user_id).all()
            total_orders = len(order_data)
            total_spends = sum(o.total_price for o in order_data if o.order_status != 'cancelled')

            if u.city and u.state:
                location = f"{u.city}, {u.state}"
            elif u.city:
                location = u.city
            elif u.state:
                location = u.state
            else:
                location = "N/A"

            results["customers"].append({
                "id": str(u.user_id),
                "userId": u.email,  
                "name": u.full_name,
                "email": u.email,
                "dateJoined": u.date_joined.strftime("%Y-%m-%d"),
                "location": location,
                "totalSpends": total_spends,
                "totalOrders": total_orders,
                "status": "active" if u.is_active else "blocked"
            })

    if entity in ["all", "products"]:
        products = Product.query.filter(
            or_(
                Product.name.ilike(search_term),
                Product.description.ilike(search_term),
                Product.sku.ilike(search_term),
                Product.tags.ilike(search_term)
            )
        ).order_by(Product.created_at.desc()).all()
        
        for p in products:
            results["products"].append({
                "id": str(p.product_id),
                "name": p.name,
                "description": p.description or "",
                "image": p.main_image_url,
                "sku": p.sku,
                "price": p.price,
                "stock": p.stock,
                "category": p.category_name,
                "petType": p.pet_type,
                "status": p.status,
                "tags": p.tags.split(",") if p.tags else []
            })

    if entity in ["all", "orders"]:
        orders = Order.query.filter(
            Order.order_number.ilike(search_term)
        ).order_by(Order.order_date.desc()).all()
        
        for o in orders:
            user = User.query.get(o.user_id)

            results["orders"].append({
                "id": str(o.order_id),
                "date": o.order_date.strftime("%Y-%m-%d"),
                "customer": user.full_name if user else "Unknown",
                "total": o.total_price,
                "status": o.order_status
            })
            
    return ok(results)

@api_bp.get("/analysis/products")
@admin_required
def analysis_products():
    analytics = ProductAnalytic.query.order_by(ProductAnalytic.year.desc(), ProductAnalytic.month.desc()).limit(100).all()
    return ok([
        {
            "product_id": a.product_id,
            "year": a.year,
            "month": a.month,
            "total_sales": a.total_sales,
            "total_orders": a.total_orders,
            "monthly_revenue": a.monthly_revenue,
        }
        for a in analytics
    ])


@api_bp.get("/analysis/sales")
@admin_required
def analysis_sales():
    sales_by_year = db.session.query(
        extract('year', Order.order_date).label('year'),
        func.sum(Order.total_price).label('total_revenue'),
        func.count(Order.order_id).label('total_orders')
    ).filter(Order.order_status != 'cancelled').group_by(extract('year', Order.order_date)).order_by('year').all()
    
    result = {}
    for row in sales_by_year:
        year = int(row.year)
        result[year] = {
            "year": year,
            "revenue": float(row.total_revenue or 0),
            "orders": int(row.total_orders or 0)
        }
    
    return ok(result)


@api_bp.get("/analysis/monthly")
@admin_required
def analysis_monthly():
    current_year = datetime.utcnow().year
    
    monthly_data = db.session.query(
        extract('month', Order.order_date).label('month'),
        func.sum(Order.total_price).label('revenue'),
        func.count(Order.order_id).label('orders')
    ).filter(
        extract('year', Order.order_date) == current_year,
        Order.order_status != 'cancelled'
    ).group_by(extract('month', Order.order_date)).order_by('month').all()
    
    months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    result = {i+1: {"month": months[i], "revenue": 0, "orders": 0} for i in range(12)}
    
    for row in monthly_data:
        month_num = int(row.month)
        result[month_num] = {
            "month": months[month_num - 1],
            "revenue": float(row.revenue or 0),
            "orders": int(row.orders or 0)
        }
    
    return ok(list(result.values()))


@api_bp.get("/analysis/product-wise")
@admin_required
def analysis_product_wise():
    current_year = datetime.utcnow().year
    
    product_sales = db.session.query(
        Product.product_id,
        Product.name,
        func.sum(OrderItem.total_price).label('total_revenue'),
        func.sum(OrderItem.quantity).label('total_quantity')
    ).join(
        OrderItem, Product.product_id == OrderItem.product_id
    ).join(
        Order, OrderItem.order_id == Order.order_id
    ).filter(
        extract('year', Order.order_date) == current_year,
        Order.order_status != 'cancelled'
    ).group_by(
        Product.product_id, Product.name
    ).order_by(
        func.sum(OrderItem.total_price).desc()
    ).limit(10).all()
    
    return ok([
        {
            "product_id": p.product_id,
            "product_name": p.name,
            "total_revenue": float(p.total_revenue or 0),
            "total_quantity": int(p.total_quantity or 0)
        }
        for p in product_sales
    ])

@api_bp.get("/notifications")
@admin_required
def list_notifications():
    user_id = request.args.get("user_id", type=int)
    q = Notification.query
    if user_id:
        q = q.filter(Notification.user_id == user_id)
    notes = q.order_by(Notification.created_at.desc()).limit(100).all()
    return ok([
        {
            "notification_id": n.notification_id,
            "user_id": n.user_id,
            "title": n.title,
            "message": n.message,
            "type": n.type,
            "link": n.link,
            "is_read": n.is_read,
            "created_at": (n.created_at.isoformat() + 'Z') if n.created_at and n.created_at.tzinfo is None else (n.created_at.isoformat() if n.created_at else None),
        }
        for n in notes
    ])


@api_bp.post("/notifications/<int:notification_id>/read")
@admin_required
def mark_notification_read(notification_id):
    n = Notification.query.get_or_404(notification_id)
    n.mark_as_read()
    db.session.commit()
    return ok({"message": "READ", "notification_id": n.notification_id, "is_read": n.is_read})


@api_bp.post("/notifications/read-all")
@admin_required
def mark_all_notifications_read():
    user_id = request.args.get("user_id", type=int)
    if not user_id:
        return jsonify({"error": "user_id is required"}), 400
    
    unread_notifications = Notification.query.filter_by(
        user_id=user_id,
        is_read=False
    ).all()
    
    for n in unread_notifications:
        n.mark_as_read()
    
    db.session.commit()
    return ok({"message": "READ-ALL", "marked_count": len(unread_notifications)})