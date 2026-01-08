import json

def test_create_pet_success(client, access_token):
    user_id = 4
    
    headers = {"Authorization": f"Bearer {access_token}"}

    payload = {
        "name": "Simba",
        "pet_type": "Cat",
        "breed": "Persian",
        "date_of_birth": "2022-05-20"
    }

    response = client.post(f"/api/users/{user_id}/pets", json=payload, headers=headers)

    print("\nResult:", "✔ Success" if response.status_code == 201 else "❌ Failed")
    print("ACTUAL STATUS:", response.status_code)

    print("ACTUAL RESPONSE:")
    print(json.dumps(response.get_json(), indent=2))

    assert response.status_code == 201

    data = response.get_json()
    assert data["name"] == "Simba"
    assert data["pet_type"] == "Cat"


# ---------------- FAILURE TEST ---------------- #

def test_create_pet_failure_missing_fields(client, access_token):
    user_id = 4
    headers = {"Authorization": f"Bearer {access_token}"}

    # Missing required fields: name, pet_type
    payload = {
        "breed": "Persian"
    }

    response = client.post(f"/api/users/{user_id}/pets", json=payload, headers=headers)

    print("\nResult:", "✔ Correct Failure" if response.status_code == 400 else "❌ Should Fail but Didn't")
    print("ACTUAL STATUS:", response.status_code)

    print("ACTUAL RESPONSE:")
    print(json.dumps(response.get_json(), indent=2))

    assert response.status_code == 400
    assert response.get_json()["error"] == "Required fields 'name' and 'pet_type' missing"
