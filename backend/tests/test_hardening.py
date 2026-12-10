"""Regression tests for input validation and ledger-safety fixes."""

import pytest
from pydantic import ValidationError

from app.blockchain.chain import Blockchain
from app.blockchain.transaction import Transaction
from app.crypto.ecdsa_wallet import ECDSAWallet
from app.crypto.mldsa_wallet import MLDSAWallet
from app.migration.engine import MigrationEngine
from app.schemas import FaucetRequest, SubmitMigrationRequest, TransferPrepareRequest
from app.services.tx_service import _normalize_recipient


@pytest.fixture
def migrated_setup():
    """A chain where an ECDSA wallet has been migrated to an ML-DSA wallet."""
    bc = Blockchain()
    engine = MigrationEngine()
    old = ECDSAWallet()
    new = MLDSAWallet()
    bc.fund_and_mine(old.address, 100.0)
    payload = engine.create_migration_payload(
        old_address=old.address,
        new_address=new.address,
        new_pubkey=new.public_key_hex,
        amount=100.0,
    )
    ok, msg = engine.execute_migration(bc, engine.sign_migration(payload, old, new))
    assert ok, msg
    return bc, old, new


def test_faucet_rejects_infinite_and_excessive_amounts():
    with pytest.raises(ValidationError):
        FaucetRequest(address="0x" + "a" * 40, amount=float("inf"))
    with pytest.raises(ValidationError):
        FaucetRequest(address="0x" + "a" * 40, amount=10_000_000)
    assert FaucetRequest(address="0x" + "a" * 40, amount=100).amount == 100


def test_transfer_amount_must_be_finite():
    with pytest.raises(ValidationError):
        TransferPrepareRequest(
            sender_address="a", recipient_address="b", amount=float("inf")
        )


def test_submit_migration_rejects_non_finite_expiry():
    fields = dict(
        sender="a", recipient="b", amount=1.0, public_key="00", new_public_key="00",
        nonce="n", timestamp=1.0, expiry=float("inf"), chain_id="c", tx_hash="h",
        signature="s", new_signature="s",
    )
    with pytest.raises(ValidationError):
        SubmitMigrationRequest(**fields)


def test_recipient_address_is_normalized_and_validated():
    addr = "0x" + "AB" * 20
    assert _normalize_recipient(f"  {addr} ") == addr.lower()
    for bad in ["", "0x123", "some_address", "0x" + "g" * 40, "ab" * 21]:
        with pytest.raises(ValueError):
            _normalize_recipient(bad)


def test_transfer_to_migrated_address_is_rejected(migrated_setup):
    bc, old, new = migrated_setup
    tx = Transaction.create(
        sender=new.address,
        recipient=old.address,
        amount=10.0,
        public_key=new.public_key_hex,
        sig_algo="mldsa",
        wallet=new,
    )
    assert bc.add_transaction(tx) is False
    assert bc.get_balance(new.address) == 100.0


def test_failed_faucet_mining_does_not_leave_pending_tx():
    def failing_persist(_chain):
        raise RuntimeError("disk full")

    bc = Blockchain(persist_callback=failing_persist)
    with pytest.raises(RuntimeError):
        bc.fund_and_mine("0x" + "a" * 40, 50.0)
    assert bc.pending_transactions == []
    assert len(bc.chain) == 1
    assert bc.get_balance("0x" + "a" * 40) == 0.0


def test_migration_with_overlong_expiry_is_rejected():
    bc = Blockchain()
    engine = MigrationEngine()
    old = ECDSAWallet()
    new = MLDSAWallet()
    bc.fund_and_mine(old.address, 100.0)
    payload = engine.create_migration_payload(
        old_address=old.address,
        new_address=new.address,
        new_pubkey=new.public_key_hex,
        amount=100.0,
    )
    payload.expiry = payload.timestamp + 365 * 24 * 3600
    ok, msg = engine.execute_migration(bc, engine.sign_migration(payload, old, new))
    assert ok is False
    assert "expiry window" in msg
    assert old.address not in bc.migrated_addresses


def test_non_finite_input_returns_422_not_500():
    import asyncio
    import json

    from fastapi.exceptions import RequestValidationError
    from app.main import validation_exception_handler

    try:
        FaucetRequest(address="0x00", amount=float("inf"))
    except ValidationError as exc:
        errors = exc.errors()
    request_error = RequestValidationError(
        [{**err, "loc": ("body", *err["loc"])} for err in errors]
    )
    response = asyncio.run(validation_exception_handler(None, request_error))
    assert response.status_code == 422
    body = json.loads(response.body)
    assert body["detail"][0]["loc"] == ["body", "amount"]
    assert body["detail"][0]["input"] == "inf"
