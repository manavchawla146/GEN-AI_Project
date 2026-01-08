from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required, get_jwt_identity
from models import User, PetProfile

chat_context_bp = Blueprint("chat_context", __name__, url_prefix="/api")


@chat_context_bp.route("/chat-context", methods=["GET", "OPTIONS"])
@jwt_required(optional=True)
def get_chat_context():
    
    if request.method == "OPTIONS":
        return jsonify({}), 200

    try:
        identity = get_jwt_identity()
        print(f"JWT identity raw: {identity}")

        if not identity:
            return jsonify({"error": "Invalid or missing token"}), 401

        user_id = None
        try:
            if isinstance(identity, int):
                user_id = identity
            elif isinstance(identity, str) and identity.isdigit():
                user_id = int(identity)
            elif isinstance(identity, dict):
                user_id = identity.get("user_id") or identity.get("userId") or identity.get("id") or identity.get("sub")
                if isinstance(user_id, str) and user_id.isdigit():
                    user_id = int(user_id)
        except Exception:
            user_id = None

        if not user_id:
            print("Could not resolve user_id from token identity:", identity)
            return jsonify({"error": "Invalid token identity"}), 401

        user = User.query.filter_by(user_id=user_id).first()
        if not user:
            print("User not found in DB for id:", user_id)
            return jsonify({"error": "User not found"}), 404

        pets = PetProfile.query.filter_by(user_id=user_id).order_by(PetProfile.created_at.desc()).all()
        pet_list = []
        for p in pets:
            pet_list.append({
                "pet_id": getattr(p, "pet_id", None),
                "user_id": getattr(p, "user_id", None),
                "name": getattr(p, "name", None),
                "pet_type": getattr(p, "pet_type", None),
                "breed": getattr(p, "breed", None),
                "gender": getattr(p, "gender", None),
                "weight": getattr(p, "weight", None),
                "date_of_birth": p.date_of_birth.strftime("%Y-%m-%d") if getattr(p, "date_of_birth", None) else None,
                "image_url": getattr(p, "image_url", None),
                "medical_conditions": getattr(p, "medical_conditions", None),
                "dietary_restrictions": getattr(p, "dietary_restrictions", None),
                "notes": getattr(p, "notes", None),
                "created_at": p.created_at.isoformat() if getattr(p, "created_at", None) else None
            })

        return jsonify({
            "user": {
                "id": user.user_id,
                "full_name": user.full_name,
                "email": user.email
            },
            "pets": pet_list
        }), 200

    except Exception as e:
        import traceback
        traceback.print_exc()
        print("chat-context error:", e)
        return jsonify({"error": str(e)}), 500
