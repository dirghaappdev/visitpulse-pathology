from datetime import datetime, timezone
from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Handler(Base):
    """Lab staff / handler available in intake and executive assignment dropdowns."""

    __tablename__ = "handlers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(60), nullable=False, default="Reception / Front Desk")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class LabTest(Base):
    """Pathology test or health package selectable in the Tests Required popup."""

    __tablename__ = "lab_tests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(140), unique=True, nullable=False, index=True)
    sample_type: Mapped[str] = mapped_column(String(60), nullable=False, default="Blood")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Visit(Base):
    """Pathology lab customer visit record and executive follow-up tracking."""

    __tablename__ = "visits"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ticket_code: Mapped[str] = mapped_column(String(32), unique=True, index=True)

    # Customer details
    customer_name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    customer_phone: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    customer_email: Mapped[str | None] = mapped_column(String(160), nullable=True)

    # Front-desk intake details
    visit_category: Mapped[str] = mapped_column(
        String(80), nullable=False, default="Sample Collection (Walk-in)"
    )
    tests_required: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    visit_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    actions_taken: Mapped[str] = mapped_column(Text, nullable=False)
    handled_by: Mapped[str | None] = mapped_column(String(100), nullable=True)

    # Executive team follow-up & marketing (latest snapshot)
    followup_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    followup_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending", index=True
    )
    assigned_executive: Mapped[str | None] = mapped_column(String(100), nullable=True)
    call_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_called_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    customer_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    satisfaction_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    marketing_interest: Mapped[str] = mapped_column(String(32), nullable=False, default="none")
    marketing_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    followup_logs: Mapped[list["FollowUpLog"]] = relationship(
        back_populates="visit",
        cascade="all, delete-orphan",
        order_by="FollowUpLog.created_at.desc(), FollowUpLog.id.desc()",
        lazy="selectin",
    )


class FollowUpLog(Base):
    """Immutable audit history of handler comments and updates on feedback calls."""

    __tablename__ = "followup_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    visit_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("visits.id", ondelete="CASCADE"), nullable=False, index=True
    )
    handler_name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    followup_status: Mapped[str] = mapped_column(String(32), nullable=False)
    customer_feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    satisfaction_rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    marketing_interest: Mapped[str] = mapped_column(String(32), nullable=False, default="none")
    marketing_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    visit: Mapped["Visit"] = relationship(back_populates="followup_logs")
