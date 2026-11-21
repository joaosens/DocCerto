"""Rotas de listagem e criação de Templates de Checklist isoladas por tenant."""

from __future__ import annotations

import re
import unicodedata

from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select

from app.db import get_session
from app.models.entities import AnalystUser, PlaybookTemplate, RequirementRule
from app.modules.auth.security import get_current_analyst
from app.schemas.api import (
    PlaybookTemplateCreate,
    PlaybookTemplateRead,
    RequirementRuleRead,
)

router = APIRouter(prefix="/api/templates", tags=["Templates"])

HTTP_422 = getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422)


def _slugify(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value)
    ascii_only = "".join(ch for ch in normalized if not unicodedata.combining(ch)).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_only).strip("-")
    return slug or "template"


def _serialize_template(session: Session, template: PlaybookTemplate) -> PlaybookTemplateRead:
    rules = list(
        session.exec(
            select(RequirementRule)
            .where(RequirementRule.template_id == template.id)
            .order_by(RequirementRule.sort_order, RequirementRule.id)
        ).all()
    )
    return PlaybookTemplateRead(
        id=template.id or 0,
        slug=template.slug,
        name=template.name,
        sector=template.sector,
        description=template.description,
        is_active=template.is_active,
        rules=[
            RequirementRuleRead(
                id=r.id or 0,
                template_id=r.template_id,
                code=r.code,
                title=r.title,
                instructions=r.instructions,
                sort_order=r.sort_order,
                allowed_formats=r.allowed_formats,
                min_pages=r.min_pages,
                max_pages=r.max_pages,
                min_sharpness_score=r.min_sharpness_score,
                must_match_target_tax_id=r.must_match_target_tax_id,
                required_keywords_csv=r.required_keywords_csv,
                max_age_days=r.max_age_days,
                allow_scanned_pdf_assisted_review=r.allow_scanned_pdf_assisted_review,
            )
            for r in rules
        ],
    )


@router.get("", response_model=list[PlaybookTemplateRead])
def list_templates(
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> list[PlaybookTemplateRead]:
    templates = list(
        session.exec(
            select(PlaybookTemplate)
            .where(
                PlaybookTemplate.tenant_id == analyst.tenant_id,
                PlaybookTemplate.is_active.is_(True),
            )
            .order_by(PlaybookTemplate.id)
        ).all()
    )
    return [_serialize_template(session, tpl) for tpl in templates]


@router.post("", response_model=PlaybookTemplateRead, status_code=status.HTTP_201_CREATED)
def create_template(
    payload: PlaybookTemplateCreate,
    analyst: AnalystUser = Depends(get_current_analyst),
    session: Session = Depends(get_session),
) -> PlaybookTemplateRead:
    base_slug = _slugify(payload.name)
    candidate_slug = base_slug
    suffix = 2
    while session.exec(
        select(PlaybookTemplate).where(
            PlaybookTemplate.tenant_id == analyst.tenant_id,
            PlaybookTemplate.slug == candidate_slug,
        )
    ).first():
        candidate_slug = f"{base_slug}-{suffix}"
        suffix += 1

    for rule in payload.rules:
        if rule.min_pages > rule.max_pages:
            raise HTTPException(
                status_code=HTTP_422,
                detail=f"Regra '{rule.title}': min_pages não pode ser maior que max_pages.",
            )

    template = PlaybookTemplate(
        tenant_id=analyst.tenant_id,
        slug=candidate_slug,
        name=payload.name.strip(),
        sector=payload.sector,
        description=payload.description.strip(),
        is_active=True,
    )
    session.add(template)
    session.commit()
    session.refresh(template)

    for idx, rule_in in enumerate(payload.rules, start=1):
        clean_code = re.sub(r"[^A-Z0-9_]+", "_", rule_in.code.strip().upper()).strip("_") or f"DOC_{idx:02d}"
        rule = RequirementRule(
            template_id=template.id or 0,
            code=clean_code,
            title=rule_in.title.strip(),
            instructions=rule_in.instructions.strip(),
            sort_order=rule_in.sort_order or idx,
            allowed_formats=rule_in.allowed_formats,
            min_pages=rule_in.min_pages,
            max_pages=rule_in.max_pages,
            min_sharpness_score=rule_in.min_sharpness_score,
            must_match_target_tax_id=rule_in.must_match_target_tax_id,
            required_keywords_csv=(rule_in.required_keywords_csv or "").strip() or None,
            max_age_days=rule_in.max_age_days,
            allow_scanned_pdf_assisted_review=rule_in.allow_scanned_pdf_assisted_review,
        )
        session.add(rule)
    session.commit()

    return _serialize_template(session, template)
