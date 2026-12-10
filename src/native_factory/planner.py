from __future__ import annotations

from pathlib import Path

from .ai_providers import generate_plan
from .models import App


def planning_prompt(app: App, goals: str = "") -> str:
    capabilities = ", ".join(app.native.capabilities) or "none selected yet"
    return f"""You are the product, mobile release, QA and store-submission planner for this app.

App: {app.native.display_name}
Suite: {app.suite}
Role: {app.app_role}
Permanent ID: {app.native.ios_bundle_id}
Native engine: {app.native.engine}
Source repository and ref deliberately omitted from external planning context.
Current native capabilities: {capabilities}
Business goals and context:
{goals.strip() or 'Ask the operator for goals, users, monetisation, regulated features and launch market.'}

Create a practical Markdown plan with these exact sections:
1. Product scope and explicit non-goals
2. Users, role permissions and critical journeys
3. Lovable implementation backlog with acceptance criteria
4. Capacitor or Expo native capability map and permission reasons
5. Supabase tables, RLS policies, storage, auth and server-side functions
6. Security and privacy data-flow inventory, including third-party SDKs
7. Apple App Privacy and Google Data Safety questions requiring human confirmation
8. Store positioning, title options, short/full description draft, keywords and screenshot storyboard
9. Real-device test matrix and reviewer-account setup
10. Git/Lovable update, TestFlight, Play Internal Testing and production rollout plan
11. Risks, unanswered questions and an approval checklist

Rules: do not invent legal claims, credentials, data practices or completed tests. Mark unknowns as HUMAN CONFIRMATION. Keep Customer, Driver, Kitchen and other role apps distinct when relevant. Production release must remain human-approved.
"""


def create_ai_plan(prompt: str) -> str:
    return generate_plan(prompt)


def write_plan_pack(
    factory_root: Path, app: App, *, goals: str = "", call_ai: bool = False
) -> tuple[Path, Path | None, str]:
    directory = factory_root / "plans" / app.slug
    directory.mkdir(parents=True, exist_ok=True)
    prompt = planning_prompt(app, goals)
    prompt_path = directory / "CHATGPT_PLANNING_PROMPT.md"
    prompt_path.write_text(prompt, encoding="utf-8")
    if not call_ai:
        return prompt_path, None, prompt
    plan = create_ai_plan(prompt)
    plan_path = directory / "APP_PLAN.md"
    plan_path.write_text(plan.strip() + "\n", encoding="utf-8")
    return prompt_path, plan_path, plan
