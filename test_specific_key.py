import urllib.request
import json
import urllib.error

BASE_URL = "http://localhost:8000"
SECRET = "tg_live_xFsqiI4-hT2xX9Rp5uB1Qn6qB9K6-KqE"

def test_chat(request_number):
    print(f"\n--- Sending Request {request_number} ---")
    req = urllib.request.Request(
        f"{BASE_URL}/v1/chat/completions",
        method="POST",
        headers={
            "Authorization": f"Bearer {SECRET}",
            "Content-Type": "application/json"
        },
        data=json.dumps({
            "model": "openai/gpt-4o",
            "messages": [{"role": "user", "content": f"Hello from test request {request_number}"}],
            "max_tokens": 128
        }).encode("utf-8")
    )
    try:
        res = urllib.request.urlopen(req)
        data = json.loads(res.read().decode())
        print(f"Status: SUCCESS (200 OK)")
        print(f"Model: {data['model']}")
        print(f"Response: {data['choices'][0]['message']['content']}")
        print(f"Usage: {data['usage']}")
    except urllib.error.HTTPError as e:
        print(f"Status: BLOCKED ({e.code} Too Many Requests)")
        print(f"Error Details: {e.read().decode()}")

if __name__ == "__main__":
    print(f"Testing TokenGuard with custom API Key: {SECRET[:12]}...")
    print("API Key Rate Limit: 2 req/min")
    
    # Request 1
    test_chat(1)
    
    # Request 2
    test_chat(2)
    
    # Request 3 (Should exceed limit and fail with 429)
    test_chat(3)
