import os
import sys
import json
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import create_app
from models import db, PromoCode
from flask_jwt_extended import create_access_token
from datetime import datetime, timedelta

def test_update_promo_success(client, auth_headers):
    with client.application.app_context():
        promo = PromoCode(
            code="WELCOME10",
            name="Welcome Offer",
            description="Initial promo",
            discount_type="percentage",
            discount_value=10,
            min_order_value=0,
            max_uses=10,
            max_uses_per_user=1,
            active=True,
            valid_from=datetime.utcnow().date(),
            valid_until=(datetime.utcnow() + timedelta(days=30)).date()
        )
        db.session.add(promo)
        db.session.commit()
        promo_id = promo.promo_id

    payload = {
        "description": "Updated description",
        "discount_value": 15
    }

    resp = client.put(f"/api/admin/promos/{promo_id}", json=payload, headers=auth_headers)

    print("\nUPDATE Promo ->", promo_id)
    print("Status Code:", resp.status_code)
    print("Response:", resp.get_data(as_text=True))

    assert resp.status_code == 200


    with client.application.app_context():
        updated = db.session.get(PromoCode, promo_id)
        assert updated is not None
        assert updated.description == "Updated description"
        assert updated.discount_value == 15



def test_delete_promo_not_found(client, auth_headers):
    fake_id = 999999

    resp = client.delete(f"/api/admin/promos/{fake_id}", headers=auth_headers)

    print("\nDELETE Promo (Not Found) ->", fake_id)
    print("Status Code:", resp.status_code)
    print("Response:", resp.get_data(as_text=True))


    assert resp.status_code == 404
    assert "Not Found" in resp.get_data(as_text=True)
