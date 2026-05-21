import urllib.request
import json
import time

BASE_URL = "http://localhost:8000"

def create_key():
    req = urllib.request.Request(
        f"{BASE_URL}/api-keys",
        method="POST",
        headers={"Content-Type": "application/json"},
        data=json.dumps({
            "name": "Test Key",
            "tenant": "t_123",
            "rateLimitReq": 2,          # Very low limit for testing
            "rateLimitTokens": 1000,
            "model": "openai/gpt-4o"
        }).encode("utf-8")
    )
    try:
        res = urllib.request.urlopen(req)
        data = json.loads(res.read().decode())
        print(f"Created Key Secret: {data['secret']}")
        return data['secret']
    except Exception as e:
        print(f"Failed to create key: {e}")
        return None

def test_chat(secret):
    req = urllib.request.Request(
        f"{BASE_URL}/v1/chat/completions",
        method="POST",
        headers={
            "Authorization": f"Bearer {secret}",
            "Content-Type": "application/json"
        },
        data=json.dumps({
            "model": "openai/gpt-4o",
            "messages": [{"role": "user", "content": "hello"}],
            "max_tokens": 128
        }).encode("utf-8")
    )
    try:
        res = urllib.request.urlopen(req)
        data = json.loads(res.read().decode())
        print("Chat Success!")
    except urllib.error.HTTPError as e:
        print(f"Chat Error ({e.code}): {e.read().decode()}")

if __name__ == "__main__":
    print("1. Creating API Key with Rate Limit: 2 req/min")
    secret = create_key()
    if secret:
        print("\n2. Sending Request 1 (Should Succeed)")
        test_chat(secret)
        
        print("\n3. Sending Request 2 (Should Succeed)")
        test_chat(secret)
        
        print("\n4. Sending Request 3 (Should Fail with 429 Too Many Requests)")
        test_chat(secret)
