from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func
from datetime import datetime

from models import db, User, Product, Review, OrderItem, Order

reviews_bp = Blueprint("reviews_bp", __name__, url_prefix="/api")

def recalc_product_rating(product_id: int):
    """
    Recalculate and persist avg_rating and review_count for a product.
    """
    agg = db.session.query(
        func.coalesce(func.avg(Review.rating), 0.0).label("avg"),
        func.count(Review.review_id).label("cnt")
    ).filter(Review.product_id == product_id).first()

    avg_rating = float(agg.avg or 0.0)
    count = int(agg.cnt or 0)

    product = Product.query.get(product_id)
    if product:
        product.avg_rating = round(avg_rating, 2)
        product.review_count = count
        db.session.commit()

def user_verified_purchase(user_id: int, product_id: int) -> bool:
    """
    Returns True if the user has any completed order containing this product.
    (Relaxed check: any order_status not 'cancelled' counts as purchase.)
    """

    q = (
        db.session.query(OrderItem.order_item_id)
        .join(Order, OrderItem.order_id == Order.order_id)
        .filter(
            Order.user_id == user_id,
            OrderItem.product_id == product_id,
            Order.order_status != 'cancelled'  
        )
        .limit(1)
    )
    return db.session.query(q.exists()).scalar()

def current_user_id() -> int:
    """
    Your access tokens use identity=str(user.user_id).
    """
    identity = get_jwt_identity()
    try:
        return int(identity)
    except (TypeError, ValueError):
        return None


@reviews_bp.get("/products/<int:product_id>/reviews")
def list_reviews(product_id):
    """
    Public: list reviews for a product + summary (avg & count).
    """
    product = Product.query.get(product_id)
    if not product:
        return jsonify({"success": False, "message": "Product not found"}), 404

    rows = (
        Review.query
        .filter(Review.product_id == product_id)
        .order_by(Review.created_at.desc())
        .all()
    )

    items = []
    for r in rows:
        user_display = None
        if r.user:
            user_display = r.user.full_name or r.user.email
        items.append({
            "id": r.review_id,
            "user_id": r.user_id,
            "user_name": user_display or "Anonymous",
            "rating": r.rating,
            "comment": r.content,
            "is_verified_purchase": r.is_verified_purchase,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        })

    return jsonify({
        "success": True,
        "product_id": product_id,
        "avg_rating": product.avg_rating or 0.0,
        "count": product.review_count or 0,
        "reviews": items
    }), 200


@reviews_bp.post("/products/<int:product_id>/reviews")
@jwt_required()
def create_or_replace_review(product_id):
    """
    Create a review for a product (1 per user). If it exists, update it.
    Body: { "rating": 1..5, "comment": "..." }
    """
    user_id = current_user_id()
    if not user_id:
        return jsonify({"success": False, "message": "Invalid token"}), 401

    product = Product.query.get(product_id)
    if not product:
        return jsonify({"success": False, "message": "Product not found"}), 404

    data = request.get_json(silent=True) or {}
    rating = data.get("rating")
    comment = (data.get("comment") or "").strip()

    try:
        rating = int(rating)
    except (TypeError, ValueError):
        return jsonify({"success": False, "message": "Rating must be an integer 1-5"}), 400

    if rating < 1 or rating > 5:
        return jsonify({"success": False, "message": "Rating must be between 1 and 5"}), 400
    if len(comment) < 5:
        return jsonify({"success": False, "message": "Comment must be at least 5 characters"}), 400

    review = Review.query.filter_by(user_id=user_id, product_id=product_id).first()
    if review:
        review.rating = rating
        review.content = comment
        review.updated_at = datetime.utcnow()
    else:
        review = Review(
            user_id=user_id,
            product_id=product_id,
            rating=rating,
            content=comment,
            created_at=datetime.utcnow(),
            is_verified_purchase=user_verified_purchase(user_id, product_id)
        )
        db.session.add(review)

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"success": False, "message": "You already reviewed this product"}), 409
    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "message": f"Server error: {e}"}), 500

    recalc_product_rating(product_id)

    return jsonify({
        "success": True,
        "message": "Review saved",
        "id": review.review_id,
        "user_name": User.query.get(user_id).full_name if User.query.get(user_id) else "You",
        "rating": review.rating,
        "comment": review.content,
        "is_verified_purchase": review.is_verified_purchase,
        "created_at": review.created_at.isoformat() if review.created_at else None
    }), 201


@reviews_bp.patch("/products/<int:product_id>/reviews/me")
@jwt_required()
def update_my_review(product_id):
    """
    Update the current user's review (rating/comment).
    """
    user_id = current_user_id()
    if not user_id:
        return jsonify({"success": False, "message": "Invalid token"}), 401

    review = Review.query.filter_by(user_id=user_id, product_id=product_id).first()
    if not review:
        return jsonify({"success": False, "message": "You have not reviewed this product"}), 404

    data = request.get_json(silent=True) or {}
    if "rating" in data:
        try:
            r = int(data["rating"])
            if r < 1 or r > 5:
                return jsonify({"success": False, "message": "Rating must be between 1 and 5"}), 400
            review.rating = r
        except (TypeError, ValueError):
            return jsonify({"success": False, "message": "Rating must be an integer 1-5"}), 400

    if "comment" in data:
        comment = (data["comment"] or "").strip()
        if len(comment) < 5:
            return jsonify({"success": False, "message": "Comment must be at least 5 characters"}), 400
        review.content = comment

    review.updated_at = datetime.utcnow()

    try:
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "message": f"Server error: {e}"}), 500

    recalc_product_rating(product_id)

    return jsonify({"success": True, "message": "Review updated"}), 200


@reviews_bp.delete("/products/<int:product_id>/reviews/me")
@jwt_required()
def delete_my_review(product_id):
    """
    Delete the current user's review.
    """
    user_id = current_user_id()
    if not user_id:
        return jsonify({"success": False, "message": "Invalid token"}), 401

    review = Review.query.filter_by(user_id=user_id, product_id=product_id).first()
    if not review:
        return jsonify({"success": False, "message": "You have not reviewed this product"}), 404

    try:
        db.session.delete(review)
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "message": f"Server error: {e}"}), 500

    recalc_product_rating(product_id)

    return jsonify({"success": True, "message": "Review deleted"}), 200

@reviews_bp.get("/reviews/featured")
def featured_reviews():
    try:
        dialect_name = None
        if db.session.bind:
            dialect_name = db.session.bind.dialect.name

        base_q = (
            db.session.query(Review, User.full_name.label("user_name"))
            .join(User, User.user_id == Review.user_id)
            .filter(Review.rating >= 4)
        )

        if dialect_name in ("sqlite", "postgresql"):
            rows = base_q.order_by(func.random()).limit(6).all()
        elif dialect_name in ("mysql",):
            rows = base_q.order_by(func.rand()).limit(6).all()
        else:
            all_rows = base_q.all()
            import random
            rows = random.sample(all_rows, min(len(all_rows), 6)) if all_rows else []

        items = []
        for row in rows:
            review_obj = row.Review if hasattr(row, "Review") else row[0]
            user_name = getattr(row, "user_name", None) or (row[1] if len(row) > 1 else None)

            review_id = getattr(review_obj, "id", None) or getattr(review_obj, "review_id", None)

            items.append({
                "id": review_id,
                "name": user_name or "Anonymous",
                "rating": int(getattr(review_obj, "rating", 0) or 0),
                "content": getattr(review_obj, "content", "") or "",
                "created_at": getattr(review_obj, "created_at", None)
            })

        return jsonify({"items": items, "count": len(items)}), 200

    except Exception as ex:
        try:
            from flask import current_app
            current_app.logger.exception("Error fetching featured reviews")
        except Exception:
            pass
        return jsonify({"items": [], "count": 0, "message": "Error fetching reviews"}), 500
