from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt
from models import db, FAQ
from datetime import datetime
from flask_mail import Message
from auth import mail  

help_bp = Blueprint("help_bp", __name__, url_prefix="/api/help")


def admin_required():
    claims = get_jwt()
    return claims.get("is_admin", False)

@help_bp.route("/faqs", methods=["GET"])
def get_faqs():
    search = request.args.get("search", "").strip().lower()
    category = request.args.get("category")

    query = FAQ.query.filter_by(is_active=True)
    if category:
        query = query.filter_by(category=category)
    if search:
        query = query.filter(FAQ.question.ilike(f"%{search}%"))

    faqs = query.order_by(FAQ.display_order.asc()).all()

    if not faqs:
        dummy_data = [
            {
                "category": "Adoption",
                "faqs": [
                    {"question": "How can I adopt a pet from Pettry?", "answer": "No, we don't deal in adoption."}
                ]
            },
            {
                "category": "Pet Care",
                "faqs": [
                    {"question": "How do I keep my pet healthy?", "answer": "Provide balanced meals, daily walks, and regular vet visits."},
                    {"question": "Can I consult a vet online?", "answer": "No, you can't book an online vet consultation from the Pettry app."}
                ]
            },
            {
                "category": "Orders & Products",
                "faqs": [
                    {"question": "When will I receive my pet supplies?", "answer": "Orders usually arrive within 3–5 business days."},
                    {"question": "Can I return a product?", "answer": "No, We don't."}
                ]
            },
            {
                "category": "General",
                "faqs": [
                    {"question": "How do I contact Pettry support?", "answer": "Email support@pettry.com or call +91 98765 43210."},
                    {"question": "Do I need an account to order?", "answer": "Yes, it is required"}
                ]
            }
        ]
        return jsonify(dummy_data), 200

    grouped = {}
    for f in faqs:
        grouped.setdefault(f.category, []).append({
            "faq_id": f.faq_id,
            "question": f.question,
            "answer": f.answer,
            "view_count": f.view_count,
            "display_order": f.display_order,
        })

    structured = [{"category": c, "faqs": lst} for c, lst in grouped.items()]
    return jsonify(structured), 200





@help_bp.route("/contact-support", methods=["POST"])
def contact_support():
    data = request.get_json() or {}
    name = data.get("name")
    email = data.get("email")
    message = data.get("message")

    if not name or not email or not message:
        return jsonify({"error": "Name, email, and message are required"}), 400

    try:
        msg = Message(
            subject=f"Support request from {name}",
            recipients=["admin@dummy.com"], 
            body=f"Name: {name}\nEmail: {email}\n\nMessage:\n{message}"
        )
        mail.send(msg)
        return jsonify({"success": True, "message": "Support message sent successfully"}), 200
    except Exception as e:
        current_app.logger.error(f"Error sending support email: {e}")
        return jsonify({"error": "Failed to send message"}), 500
