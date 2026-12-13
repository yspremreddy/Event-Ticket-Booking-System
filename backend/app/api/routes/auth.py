"""/api/auth endpoints."""

from fastapi import APIRouter, status

from app.api.deps import AuthServiceDep, CurrentUserDep
from app.schemas.auth import LoginRequest, RegisterRequest, TokenOut, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", status_code=status.HTTP_201_CREATED, response_model=UserOut)
def register(payload: RegisterRequest, auth: AuthServiceDep) -> UserOut:
    """Create a new (non-admin) user account."""
    return UserOut.model_validate(auth.register(payload))


@router.post("/login", response_model=TokenOut)
def login(payload: LoginRequest, auth: AuthServiceDep) -> TokenOut:
    """Exchange email + password for a bearer access token."""
    return auth.login(payload)


@router.get("/me", response_model=UserOut)
def me(current_user: CurrentUserDep) -> UserOut:
    """Return the authenticated user (used by the SPA to restore a session)."""
    return UserOut.model_validate(current_user)
