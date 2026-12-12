import pytest

from api.release import browser_page


def test_public_settings(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://demo.supabase.co/")
    monkeypatch.setenv("SUPABASE_KEY", "sb_publishable_sample")
    monkeypatch.setenv("GEMINI_API_KEY", "provider-secret")
    monkeypatch.setenv("DATABASE_URL", "database-secret")
    page = browser_page("<head></head>")
    assert "https://demo.supabase.co" in page and "sb_publishable_sample" in page
    assert "secret" not in page


@pytest.mark.parametrize(
    "key", ["sb_secret_sample", "eyJhbGciOi", 'sb_publishable_"><script>']
)
def test_refuse_private_or_invalid_keys(monkeypatch, key):
    monkeypatch.setenv("SUPABASE_URL", "https://demo.supabase.co")
    monkeypatch.setenv("SUPABASE_KEY", key)
    with pytest.raises(ValueError):
        browser_page("<head></head>")
