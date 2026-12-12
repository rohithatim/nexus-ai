from api.store import render
from evaluations.benchmark import corpus, metrics


def test_recall_and_rank():
    assert metrics([1, 2, 6, 0])["recall@5"] == 0.5
    assert metrics([1, 2, 0])["mrr@20"] == 0.5


def test_sample():
    pages = render(corpus())
    assert len(pages) == 12 and "Retention" in pages[-1][0]
