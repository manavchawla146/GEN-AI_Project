from flask import Blueprint, request, jsonify
from models import db, PromotionSubscription
from datetime import datetime
import re

promotion_subscription_bp = Blueprint("promotion_subscription_bp", __name__)
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

@promotion_subscription_bp.post("/api/subscribe")
def subscribe():
    data = request.get_json() or {}
    email = (data.get("email") or "").strip().lower()
    if not EMAIL_RE.match(email):
        return jsonify({"success": False, "message": "Enter a valid email."}), 400

    sub = PromotionSubscription.query.filter_by(email=email).first()
    if sub:
        if not sub.is_active:
            sub.is_active = True
            sub.subscribed_at = datetime.utcnow()
            db.session.commit()
        return jsonify({"success": True, "message": "You're already subscribed.", "is_active": True}), 200

    sub = PromotionSubscription(email=email, is_active=True)
    db.session.add(sub)
    db.session.commit()
    return jsonify({"success": True, "message": "Subscribed successfully.", "is_active": True}), 201


@promotion_subscription_bp.post("/api/unsubscribe")
def unsubscribe():
    data = request.get_json() or {}
    email = (data.get("email") or "").strip().lower()
    if not EMAIL_RE.match(email):
        return jsonify({"success": False, "message": "Enter a valid email."}), 400

    sub = PromotionSubscription.query.filter_by(email=email).first()
    if not sub:
        return jsonify({"success": True, "message": "This email is not subscribed.", "is_active": False}), 200

    if not sub.is_active:
        return jsonify({"success": True, "message": "You're already unsubscribed.", "is_active": False}), 200

    sub.is_active = False
    db.session.commit()
    return jsonify({"success": True, "message": "You've been unsubscribed.", "is_active": False}), 200
