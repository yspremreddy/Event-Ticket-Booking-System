"""UTCDateTime column type: every stored instant is UTC and comes back tz-aware."""

from datetime import UTC, datetime, timedelta, timezone

import pytest
from sqlalchemy import Integer, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

from app.db.types import UTCDateTime


class _Base(DeclarativeBase):
    pass


class _Stamp(_Base):
    __tablename__ = "stamps"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    at: Mapped[datetime] = mapped_column(UTCDateTime())


@pytest.fixture
def session(tmp_path) -> Session:
    engine = create_engine(f"sqlite:///{tmp_path / 'types.db'}")
    _Base.metadata.create_all(engine)
    with Session(engine) as s:
        yield s


def test_naive_datetime_is_rejected(session: Session) -> None:
    session.add(_Stamp(at=datetime(2030, 1, 1, 12, 0)))

    with pytest.raises(Exception, match="timezone-aware"):
        session.flush()


def test_aware_datetime_round_trips_as_utc(session: Session) -> None:
    ist = timezone(timedelta(hours=5, minutes=30))
    session.add(_Stamp(id=1, at=datetime(2030, 1, 1, 17, 30, tzinfo=ist)))
    session.commit()
    session.expire_all()

    loaded = session.get(_Stamp, 1)

    assert loaded.at == datetime(2030, 1, 1, 12, 0, tzinfo=UTC)
    assert loaded.at.utcoffset() == timedelta(0)


def test_null_passes_through(session: Session) -> None:
    column_type = UTCDateTime()

    assert column_type.process_bind_param(None, dialect=None) is None
    assert column_type.process_result_value(None, dialect=None) is None
