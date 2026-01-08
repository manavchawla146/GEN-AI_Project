from flask import Blueprint, jsonify, current_app, request
from sqlalchemy.exc import SQLAlchemyError
import random

from models import db, FAQ

faqs_bp = Blueprint("faqs_bp", __name__)

@faqs_bp.route("/api/faqs/home/", methods=["GET", "OPTIONS"])
def get_home_faqs():
    """
    Returns up to 4 active FAQs for the homepage in the shape:
      { "items": [ { faq_id, question, answer, category }, ... ] }

    Guarantees JSON responses so frontend doesn't try to parse HTML.
    """
    if request.method == "OPTIONS":
        return jsonify({"items": []}), 200

    try:
        faqs_query = FAQ.query.filter_by(is_active=True)

        try:
            faqs = faqs_query.order_by(FAQ.display_order.asc(), FAQ.created_at.desc()).all()
        except Exception:
            faqs = faqs_query.all()

        if not faqs:
            return jsonify({"items": []}), 200

        selected = random.sample(faqs, 4) if len(faqs) > 4 else faqs

        data = [
            {
                "faq_id": int(f.faq_id),
                "question": f.question or "",
                "answer": f.answer or ""
            }
            for f in selected
        ]

        return jsonify({"items": data}), 200

    except SQLAlchemyError:
        current_app.logger.exception("Database error while fetching FAQs for homepage")
        
        return jsonify({"message": "Database error fetching FAQs", "items": []}), 500
    except Exception:
        current_app.logger.exception("Unexpected error while fetching FAQs for homepage")
        return jsonify({"message": "Unexpected server error", "items": []}), 500
