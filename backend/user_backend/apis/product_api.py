from flask import Blueprint, request, jsonify
from sqlalchemy import or_, desc
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import db, Product, Review, PetProfile, User, CartItem

product_api_bp = Blueprint("product_api_bp", __name__)


def parse_tags_csv(tags_field):
    """Return list of normalized tags given CSV string or list."""
    if tags_field is None:
        return []
    if isinstance(tags_field, (list, tuple)):
        return [str(t).strip().lower() for t in tags_field if t and str(t).strip()]
    return [t.strip().lower() for t in str(tags_field).split(",") if t.strip()]


def normalize_text(s):
    return str(s).strip().lower() if s is not None else ""


def compute_stock_message(stock):
    """
    Returns a tuple (status_key, message)
    status_key: one of 'in_stock', 'limited', 'low', 'out_of_stock'
    message: human readable
    """
    try:
        stock = int(stock) if stock is not None else 0
    except Exception:
        stock = 0

    if stock <= 0:
        return ("out_of_stock", "Out of Stock")
    if stock < 10:
        return ("low", f"Only {stock} left")
    if stock < 20:
        return ("limited", "Limited Stock")
    return ("in_stock", "In Stock")


def product_to_card_dict(p: Product):
    """
    Shape tailored for the front-end product card usage.
    Includes stock, stock_status, stock_message, available boolean.
    """
    price = p.price or 0.0
    eff = p.discount_price if (p.discount_price is not None and p.discount_price > 0) else price
    discount_percent = None
    if p.discount_price and price and p.discount_price < price:
        try:
            discount_percent = int(round((price - p.discount_price) * 100.0 / price))
        except Exception:
            discount_percent = None

    tag_list = parse_tags_csv(p.tags)

    stock = p.stock if p.stock is not None else 0
    stock_key, stock_msg = compute_stock_message(stock)
    available = stock > 0

    return {
        "id": p.product_id,
        "product_id": p.product_id,
        "name": p.name,
        "description": p.short_description or (p.description[:120] + "…") if p.description else "",
        "image": p.main_image_url,
        "price": round(eff, 2),
        "current_price": round(eff, 2),
        "originalPrice": round(price, 2) if discount_percent else None,
        "discount": discount_percent,
        "rating": round(p.avg_rating or 0),
        "review_count": p.review_count or 0,
        "pet_type": p.pet_type,
        "category_name": p.category_name,
        "is_active": p.is_active,
        "tags": p.tags,
        "tag_list": tag_list,
        "is_featured": getattr(p, "is_featured", False),
        "vet_recommended": getattr(p, "vet_recommended", False),
        "recommended_by_vet": getattr(p, "recommended_by_vet", False),
        "discount_price": p.discount_price,
        "price_raw": price,
        "stock": stock,
        "stock_status": stock_key,
        "stock_message": stock_msg,
        "available": available,
    }


def product_to_detail_dict(p: Product):
    d = product_to_card_dict(p)
    d.update({
        "sku": p.sku,
        "features": p.features,
        "ingredients": p.ingredients,
        "stock": p.stock,
        "weight": p.weight,
        "dimensions": p.dimensions,
        "createdAt": p.created_at.isoformat() if p.created_at else None,
        "updatedAt": p.updated_at.isoformat() if p.updated_at else None,
        "category_id": getattr(p, "category_id", None),
    })
    return d


def text_matches_tokens(text, tokens):
    """Simple substring match (case-insensitive) against any token in tokens list."""
    if not text or not tokens:
        return False
    low = normalize_text(text)
    for t in tokens:
        if not t:
            continue
        if str(t).lower() in low:
            return True
    return False


def product_matches_tokens(product: Product, tokens):
    """Check product fields & tags for any token."""
    if not product or not tokens:
        return False

    tags = parse_tags_csv(product.tags)
    for tok in tokens:
        t = str(tok).strip().lower()
        if not t:
            continue
        if t in tags:
            return True

    fields = [
        product.name,
        product.short_description,
        product.description,
        product.category_name,
        product.pet_type,
    ]
    for f in fields:
        if text_matches_tokens(f, tokens):
            return True

    return False


def is_deal_product(product: Product):
    """Decide if product qualifies as 'deal' based on tags or discount fields."""
    tags = parse_tags_csv(product.tags)
    deal_candidates = ["deal", "offer", "sale", "discount", "bestdeal", "bestoffer", "clearance",
                       "10%", "20%", "30%", "40%", "50%", "60%", "70%", "80%", "90%"]
    for t in tags:
        for c in deal_candidates:
            if c in t:
                return True
    try:
        if product.discount_price is not None and product.price and product.discount_price < product.price:
            return True
    except Exception:
        pass
    if getattr(product, "is_on_sale", False) or getattr(product, "on_sale", False):
        return True
    return False


def is_vet_product(product: Product):
    """Decide if product is vet recommended by tags or boolean flags."""
    tags = parse_tags_csv(product.tags)
    vet_candidates = ["vet", "veterin", "veterinary", "veterinarian",
                      "vetrecommended", "vet-recommended", "recommended-by-vet"]
    for t in tags:
        for c in vet_candidates:
            if c in t:
                return True
    if getattr(product, "vet_recommended", False) or getattr(product, "recommended_by_vet", False):
        return True
    return False


@product_api_bp.get("/api/products")
def list_products():
    """
    Query params (all optional):
      q, pet_type, category, sort, page, per_page, featured
    """
    q = (request.args.get("q") or "").strip()
    pet_type = (request.args.get("pet_type") or "").strip()
    category = (request.args.get("category") or "").strip()
    featured = (request.args.get("featured") or "").strip().lower() in ("1", "true", "yes")

    sort = request.args.get("sort") or ""
    try:
        page = max(int(request.args.get("page", 1)), 1)
    except Exception:
        page = 1
    try:
        per_page = min(max(int(request.args.get("per_page", 12)), 1), 60)
    except Exception:
        per_page = 12

    query = Product.query.filter_by(is_active=True)

    if q:
        like = f"%{q}%"
        query = query.filter(or_(
            Product.name.ilike(like),
            Product.description.ilike(like),
            Product.short_description.ilike(like),
            Product.tags.ilike(like),
            Product.category_name.ilike(like),
        ))

    if pet_type:
        query = query.filter(Product.pet_type.ilike(pet_type))

    if category:
        query = query.filter(Product.category_name.ilike(category))

    if featured:
        query = query.filter_by(is_featured=True)

    if sort == "new":
        query = query.order_by(desc(Product.created_at))
    elif sort == "price_asc":
        query = query.order_by(Product.discount_price.is_(None), Product.discount_price, Product.price)
    elif sort == "price_desc":
        query = query.order_by(desc(Product.discount_price), desc(Product.price))
    elif sort == "rating":
        query = query.order_by(desc(Product.avg_rating), desc(Product.review_count))
    elif sort == "popular":
        query = query.order_by(desc(Product.review_count), desc(Product.avg_rating))
    else:
        query = query.order_by(desc(Product.created_at))

    paged = query.paginate(page=page, per_page=per_page, error_out=False)

    items = [product_to_card_dict(p) for p in paged.items]
    return jsonify({
        "items": items,
        "page": paged.page,
        "per_page": paged.per_page,
        "total": paged.total,
        "pages": paged.pages
    }), 200


@product_api_bp.get("/api/products/<int:product_id>")
def get_product(product_id: int):
    p = Product.query.get_or_404(product_id)
    return jsonify(product_to_detail_dict(p)), 200


@product_api_bp.get("/api/products/home_sections")
@jwt_required(optional=True)
def get_home_sections():
    try:
        limit = int(request.args.get("limit", 12))
    except Exception:
        limit = 12
    limit = max(1, min(limit, 60))

    identity = get_jwt_identity()  

    user_pets = []
    if identity:
        try:
            user_id = identity
            pets = PetProfile.query.filter_by(user_id=user_id).all()
            for pet in pets:
                tokens = []
                if pet.pet_type:
                    tokens.append(pet.pet_type)
                if pet.breed:
                    tokens.append(pet.breed)
                if pet.name:
                    tokens.append(pet.name)
                if pet.medical_conditions:
                    if isinstance(pet.medical_conditions, (list, tuple)):
                        tokens.extend([str(x) for x in pet.medical_conditions if x])
                    else:
                        tokens.extend([x.strip() for x in str(pet.medical_conditions).split(",") if x.strip()])
                if pet.dietary_restrictions:
                    if isinstance(pet.dietary_restrictions, (list, tuple)):
                        tokens.extend([str(x) for x in pet.dietary_restrictions if x])
                    else:
                        tokens.extend([x.strip() for x in str(pet.dietary_restrictions).split(",") if x.strip()])
                normalized = [t.strip().lower() for t in tokens if t and str(t).strip()]
                if normalized:
                    user_pets.append({"pet_id": pet.pet_id, "tokens": normalized})
        except Exception:
            user_pets = []

    prods = Product.query.filter_by(is_active=True).order_by(desc(Product.created_at)).all()

    personalized = []
    deals = []
    vet_recommended = []
    others = []

    assigned_ids = set()

    all_user_tokens = []
    if user_pets:
        for up in user_pets:
            all_user_tokens.extend(up.get("tokens", []))
    all_user_tokens = list(dict.fromkeys([t for t in all_user_tokens if t]))

    for p in prods:
        pid = p.product_id
        if pid in assigned_ids:
            continue

        card = product_to_card_dict(p)

        is_personalized = False
        if all_user_tokens:
            try:
                if product_matches_tokens(p, all_user_tokens):
                    is_personalized = True
            except Exception:
                is_personalized = False

        if not is_personalized and hasattr(p, "personalized") and getattr(p, "personalized", False):
            is_personalized = True
        if not is_personalized and hasattr(p, "matches_pet") and getattr(p, "matches_pet", False):
            is_personalized = True
        if not is_personalized and p.pet_type and any(p.pet_type.strip().lower() == t for t in all_user_tokens):
            is_personalized = True

        if is_personalized:
            if len(personalized) < limit:
                personalized.append(card)
            assigned_ids.add(pid)
            continue

        try:
            if is_deal_product(p):
                if len(deals) < limit:
                    deals.append(card)
                assigned_ids.add(pid)
                continue
        except Exception:
            pass

        try:
            if is_vet_product(p):
                if len(vet_recommended) < limit:
                    vet_recommended.append(card)
                assigned_ids.add(pid)
                continue
        except Exception:
            pass

        if len(others) < limit:
            others.append(card)
            assigned_ids.add(pid)

        if (len(personalized) >= limit and len(deals) >= limit and
                len(vet_recommended) >= limit and len(others) >= limit):
            break

    return jsonify({
        "personalized": personalized,
        "deals": deals,
        "vetRecommended": vet_recommended,
        "others": others,
    }), 200


@product_api_bp.post("/api/cart/reconcile")
@jwt_required()
def reconcile_cart():
    """
    Reconcile the current user's cart against live stock:
      - Caps quantities to available stock
      - Removes items with 0 stock
    """
    identity = get_jwt_identity()
    if not identity:
        return jsonify({"message": "Unauthorized"}), 401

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

            stock = prod.stock if prod.stock is not None else 0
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
