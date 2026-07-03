"""
Tratamento global de erros da API (Fase 1.4).

Registra exception handlers que:
- convertem erros da API do Clash Royale (upstream) em respostas HTTP
  padronizadas, sem vazar mensagens internas para o cliente;
- capturam qualquer exceção não tratada, logam o traceback completo no
  servidor e devolvem um 500 genérico.

Formato padrão de erro: {"detail": <mensagem>, "code": <código estável>}.
`detail` mantém a convenção do FastAPI (HTTPException usa o mesmo campo);
`code` é um identificador estável para o frontend tratar casos específicos.
"""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from collection.api_client import NotFoundError, RateLimitError, RoyaleAPIError

logger = logging.getLogger(__name__)


def _error_json(
    status_code: int,
    message: str,
    code: str,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"detail": message, "code": code},
        headers=headers,
    )


def register_exception_handlers(app: FastAPI, allowed_origins: list[str]) -> None:
    """Registra os handlers globais. Chamar uma vez na criação da app."""

    @app.exception_handler(RoyaleAPIError)
    async def royale_api_error_handler(request: Request, exc: RoyaleAPIError) -> JSONResponse:
        if isinstance(exc, NotFoundError):
            return _error_json(
                404, "Recurso não encontrado na API do Clash Royale.", "upstream_not_found"
            )
        if isinstance(exc, RateLimitError):
            logger.warning("Rate limit da API do Clash Royale em %s", request.url.path)
            return _error_json(
                429,
                "Limite de requisições da API do Clash Royale atingido. Tente novamente em instantes.",
                "upstream_rate_limited",
            )
        # A mensagem original (que pode conter URLs/tokens) fica só no log.
        logger.warning("Erro upstream em %s: %r", request.url.path, exc)
        return _error_json(
            502, "Falha ao consultar a API do Clash Royale. Tente novamente.", "upstream_error"
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        # Traceback completo vai para o log do servidor — nunca para a resposta.
        logger.exception("Erro não tratado em %s %s", request.method, request.url.path)
        # Este handler roda no ServerErrorMiddleware do Starlette, que fica FORA
        # do CORSMiddleware — então os headers CORS precisam ser postos à mão,
        # senão o browser esconde o 500 do frontend como "erro de CORS".
        headers: dict[str, str] = {}
        origin = request.headers.get("origin")
        if origin:
            if "*" in allowed_origins:
                headers["Access-Control-Allow-Origin"] = "*"
            elif origin in allowed_origins:
                headers["Access-Control-Allow-Origin"] = origin
                headers["Vary"] = "Origin"
        return _error_json(500, "Erro interno do servidor.", "internal_error", headers=headers)
