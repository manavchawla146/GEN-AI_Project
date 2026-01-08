from app import create_app
from models import db, Settings
from flask_jwt_extended import create_access_token


def test_update_setting_success(client, auth_headers):
    with client.application.app_context():
        s = Settings(
            setting_name="delivery_charges",
            setting_value=json.dumps({"normal": 30})
        )
        db.session.add(s)
        db.session.commit()
        setting_id = s.id

    payload = {
        "setting_name": "delivery_charges",
        "setting_value": {"normal": 49}
    }

    resp = client.put(f"/api/admin/settings/{setting_id}", json=payload, headers=auth_headers)

    print("UPDATE Setting ->", setting_id)
    print("Status Code:", resp.status_code)
    print("JSON Output:", resp.get_data(as_text=True))

    assert resp.status_code == 200

    with client.application.app_context():
        updated = db.session.get(Settings, setting_id)
        assert updated is not None
        assert json.loads(updated.setting_value)["normal"] == 49

def test_update_setting_not_found(client, auth_headers):
    fake_id = 999999

    payload = {
        "setting_name": "nonexisting",
        "setting_value": {"x": 1}
    }

    resp = client.put(f"/api/admin/settings/{fake_id}", json=payload, headers=auth_headers)

    print("UPDATE Setting (Not Found) ->", fake_id)
    print("Status Code:", resp.status_code)
    print("JSON Output:", resp.get_data(as_text=True))

    assert resp.status_code == 404
    assert "Not Found" in resp.get_data(as_text=True)