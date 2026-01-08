import json

# -----------------------------------------
# ✅ Test 1: Contact Support - SUCCESS
# -----------------------------------------
def test_contact_support_success(client):
    payload = {
        "name": "John Doe",
        "email": "john@example.com",
        "message": "I need help with my account."
    }

    response = client.post("/api/help/contact-support", json=payload)

    print("\n--- SUCCESS TEST RESULT ---")
    print("STATUS:", response.status_code)
    print("RESPONSE:")
    print(json.dumps(response.get_json(), indent=2))

    assert response.status_code == 200
    assert response.get_json()["success"] is True
    assert "sent successfully" in response.get_json()["message"]


# -----------------------------------------
# ❌ Test 2: Contact Support - FAILURE (Missing fields)
# -----------------------------------------
def test_contact_support_failure_missing_fields(client):
    payload = {
        "email": "john@example.com"
        # name missing
        # message missing
    }

    response = client.post("/api/help/contact-support", json=payload)

    print("\n--- FAILURE TEST RESULT ---")
    print("STATUS:", response.status_code)
    print("RESPONSE:")
    print(json.dumps(response.get_json(), indent=2))

    assert response.status_code == 400
    assert response.get_json()["error"] == "Name, email, and message are required"
