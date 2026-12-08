"""
Sistema de RH — servidor Flask + SQLite.

Controle de pessoas por filial: funcionários (dados pessoais, trabalhistas,
endereço, contatos, bancários, documentos, dependentes, advertências,
atestados, EPI, desenvolvimento, desligamento e linha do tempo),
departamentos e cargos compartilhados entre as filiais.

A interface é uma página única em static/ que conversa com a API /api/*.
"""
import json
import os
import shutil
import socket
import sqlite3
import sys
import uuid
from datetime import date, datetime

from flask import Flask, g, jsonify, request, send_from_directory, send_file, abort

BASE = os.path.dirname(os.path.abspath(__file__))


def carregar_env():
    """Lê o .env (chave=valor) sem depender de bibliotecas extras."""
    caminho = os.path.join(BASE, ".env")
    if not os.path.exists(caminho):
        return
    with open(caminho, encoding="utf-8") as f:
        for linha in f:
            linha = linha.strip()
            if not linha or linha.startswith("#") or "=" not in linha:
                continue
            chave, valor = linha.split("=", 1)
            os.environ.setdefault(chave.strip(), valor.strip())


carregar_env()

PORT = int(os.environ.get("PORT", "3016"))
DADOS = os.environ.get("DADOS_DIR", os.path.join(BASE, "dados"))
DB_PATH = os.path.join(DADOS, "rh.db")
ANEXOS = os.path.join(DADOS, "anexos")
FOTOS = os.path.join(DADOS, "fotos")
BACKUPS = os.path.join(DADOS, "backups")
BACKUP_DIAS = int(os.environ.get("BACKUP_DIAS", "30"))
EXEMPLOS = os.environ.get("DADOS_EXEMPLO", "1") != "0"
MAX_ANEXO_MB = int(os.environ.get("MAX_ANEXO_MB", "20"))

app = Flask(__name__, static_folder="static", static_url_path="/static")
app.json.ensure_ascii = False
app.config["MAX_CONTENT_LENGTH"] = MAX_ANEXO_MB * 1024 * 1024

SCHEMA = """
CREATE TABLE IF NOT EXISTS filiais (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    sigla TEXT,
    cnpj TEXT,
    cidade TEXT,
    uf TEXT,
    ativa INTEGER DEFAULT 1,
    criado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS departamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    sigla TEXT,
    responsavel_modo TEXT DEFAULT 'unico',      -- unico | por_filial
    responsavel_id INTEGER,
    status TEXT DEFAULT 'ativo',                 -- ativo | desativado
    cor TEXT DEFAULT '#6366f1',
    descricao TEXT,
    criado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS departamento_responsaveis (
    departamento_id INTEGER NOT NULL,
    filial_id INTEGER NOT NULL,
    funcionario_id INTEGER,
    PRIMARY KEY (departamento_id, filial_id)
);
CREATE TABLE IF NOT EXISTS cargos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT,
    nome TEXT NOT NULL,
    cbo TEXT,
    departamento_id INTEGER,
    nivel TEXT,
    salario_min REAL,
    salario_max REAL,
    carga_horaria REAL,
    status TEXT DEFAULT 'ativo',
    descricao TEXT,
    requisitos TEXT,
    responsabilidades TEXT,
    criado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS funcionarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    matricula TEXT UNIQUE,
    nome TEXT NOT NULL,
    cpf TEXT,
    rg TEXT,
    rg_orgao TEXT,
    data_nascimento TEXT,
    genero TEXT,
    estado_civil TEXT,
    nacionalidade TEXT DEFAULT 'Brasileira',
    naturalidade TEXT,
    pis TEXT,
    ctps TEXT,
    filial_id INTEGER,
    cargo_id INTEGER,
    departamento_id INTEGER,
    gestor_id INTEGER,
    data_admissao TEXT,
    tipo_contrato TEXT,
    jornada TEXT,
    salario REAL,
    status TEXT DEFAULT 'ativo',                 -- ativo | afastado | desligado
    afast_motivo TEXT,
    afast_inicio TEXT,
    afast_retorno TEXT,
    cep TEXT, logradouro TEXT, numero TEXT, complemento TEXT,
    bairro TEXT, cidade TEXT, uf TEXT,
    email TEXT, telefone TEXT, celular TEXT,
    emergencia_nome TEXT, emergencia_telefone TEXT,
    banco TEXT, tipo_conta TEXT, agencia TEXT, conta TEXT,
    pix_tipo TEXT, pix_chave TEXT,
    deslig_data TEXT, deslig_tipo TEXT, deslig_aviso TEXT, deslig_motivo TEXT,
    deslig_recontratar TEXT, deslig_obs TEXT,
    observacoes TEXT,
    foto TEXT,
    criado_em TEXT DEFAULT (datetime('now','localtime')),
    atualizado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS documentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    funcionario_id INTEGER NOT NULL,
    categoria TEXT,
    nome TEXT,
    arquivo TEXT,
    nome_original TEXT,
    mime TEXT,
    tamanho INTEGER,
    validade TEXT,
    observacoes TEXT,
    criado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS dependentes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    funcionario_id INTEGER NOT NULL,
    nome TEXT, parentesco TEXT, data_nascimento TEXT, cpf TEXT,
    dependente_ir TEXT, plano_saude TEXT, observacoes TEXT,
    criado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS advertencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    funcionario_id INTEGER NOT NULL,
    data TEXT, tipo TEXT, motivo TEXT, descricao TEXT,
    dias_suspensao INTEGER, aplicada_por TEXT, documento_id INTEGER,
    criado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS atestados (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    funcionario_id INTEGER NOT NULL,
    data_inicio TEXT, dias INTEGER, tipo TEXT, cid TEXT,
    medico TEXT, crm TEXT, observacoes TEXT, documento_id INTEGER,
    criado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS epis (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    funcionario_id INTEGER NOT NULL,
    item TEXT, ca TEXT, quantidade INTEGER, data_entrega TEXT,
    data_troca TEXT, data_devolucao TEXT, observacoes TEXT, documento_id INTEGER,
    criado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS desenvolvimento (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    funcionario_id INTEGER NOT NULL,
    tipo TEXT, titulo TEXT, instituicao TEXT, data TEXT,
    carga_horaria REAL, resultado TEXT, observacoes TEXT, documento_id INTEGER,
    criado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS historico (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    funcionario_id INTEGER NOT NULL,
    data TEXT,
    tipo TEXT,              -- admissao, transferencia, promocao, reajuste, afastamento, retorno, desligamento, reativacao, alteracao
    titulo TEXT,
    descricao TEXT,
    dados TEXT,
    criado_em TEXT DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS ix_func_filial ON funcionarios(filial_id);
CREATE INDEX IF NOT EXISTS ix_hist_func ON historico(funcionario_id);
"""

# Sub-cadastros do funcionário: tabela -> colunas editáveis
SUBS = {
    "dependentes": ["nome", "parentesco", "data_nascimento", "cpf", "dependente_ir", "plano_saude", "observacoes"],
    "advertencias": ["data", "tipo", "motivo", "descricao", "dias_suspensao", "aplicada_por", "documento_id"],
    "atestados": ["data_inicio", "dias", "tipo", "cid", "medico", "crm", "observacoes", "documento_id"],
    "epis": ["item", "ca", "quantidade", "data_entrega", "data_troca", "data_devolucao", "observacoes", "documento_id"],
    "desenvolvimento": ["tipo", "titulo", "instituicao", "data", "carga_horaria", "resultado", "observacoes", "documento_id"],
}
SUB_ORDEM = {
    "dependentes": "nome", "advertencias": "data DESC", "atestados": "data_inicio DESC",
    "epis": "data_entrega DESC", "desenvolvimento": "data DESC",
}

# Campos que o formulário do funcionário pode gravar direto.
# Filial, cargo, salário e status mudam só pelas ações (transferir, movimentar,
# afastar, desligar) para que tudo fique registrado na linha do tempo.
CAMPOS_FUNC = [
    "nome", "cpf", "rg", "rg_orgao", "data_nascimento", "genero", "estado_civil", "nacionalidade",
    "naturalidade", "pis", "ctps", "departamento_id", "gestor_id", "data_admissao", "tipo_contrato",
    "jornada", "cep", "logradouro", "numero", "complemento", "bairro", "cidade", "uf", "email",
    "telefone", "celular", "emergencia_nome", "emergencia_telefone", "banco", "tipo_conta", "agencia",
    "conta", "pix_tipo", "pix_chave", "observacoes",
]
CAMPOS_FUNC_CRIACAO = CAMPOS_FUNC + ["filial_id", "cargo_id", "salario"]


# ---------------------------------------------------------------- banco
def conectar():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def db():
    if "db" not in g:
        g.db = conectar()
    return g.db


@app.teardown_appcontext
def fechar(_exc):
    con = g.pop("db", None)
    if con is not None:
        con.close()


def linhas(sql, args=()):
    return [dict(r) for r in db().execute(sql, args).fetchall()]


def linha(sql, args=()):
    r = db().execute(sql, args).fetchone()
    return dict(r) if r else None


def hoje():
    return date.today().isoformat()


def limpar(v):
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def erro(msg, codigo=400):
    return jsonify({"erro": msg}), codigo


def so_digitos(v):
    return "".join(c for c in (v or "") if c.isdigit())


def cpf_valido(cpf):
    d = so_digitos(cpf)
    if len(d) != 11 or d == d[0] * 11:
        return False
    for n in (9, 10):
        s = sum(int(d[i]) * (n + 1 - i) for i in range(n))
        dv = (s * 10) % 11 % 10
        if dv != int(d[n]):
            return False
    return True


def registrar(fid, tipo, titulo, descricao=None, data=None, dados=None):
    db().execute(
        "INSERT INTO historico (funcionario_id, data, tipo, titulo, descricao, dados) VALUES (?,?,?,?,?,?)",
        (fid, data or hoje(), tipo, titulo, descricao, json.dumps(dados, ensure_ascii=False) if dados else None),
    )


def nome_de(tabela, id_):
    if not id_:
        return None
    r = linha(f"SELECT nome FROM {tabela} WHERE id=?", (id_,))
    return r["nome"] if r else None


def moeda(v):
    if v is None:
        return "—"
    s = f"{float(v):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return "R$ " + s


def proxima_matricula():
    r = linha("SELECT MAX(CAST(matricula AS INTEGER)) AS m FROM funcionarios")
    return str((r["m"] or 0) + 1).zfill(5)


# ---------------------------------------------------------------- páginas
@app.route("/")
def index():
    return send_from_directory(os.path.join(BASE, "static"), "index.html")


@app.errorhandler(413)
def grande(_e):
    return erro(f"Arquivo maior que {MAX_ANEXO_MB} MB.", 413)


# ---------------------------------------------------------------- referência
@app.get("/api/referencia")
def referencia():
    """Tudo que a interface precisa ter em memória para listas e filtros."""
    return jsonify({
        "filiais": linhas("""SELECT f.*, (SELECT COUNT(*) FROM funcionarios WHERE filial_id=f.id AND status!='desligado') AS headcount
                             FROM filiais f ORDER BY f.nome"""),
        "departamentos": listar_departamentos(),
        "cargos": linhas("""SELECT c.*, d.nome AS departamento_nome, d.cor AS departamento_cor
                            FROM cargos c LEFT JOIN departamentos d ON d.id=c.departamento_id
                            ORDER BY c.nome"""),
        "funcionarios": listar_funcionarios(),
        "hoje": hoje(),
    })


# ---------------------------------------------------------------- filiais
@app.post("/api/filiais")
def filial_criar():
    d = request.get_json(force=True)
    if not limpar(d.get("nome")):
        return erro("Informe o nome da filial.")
    cur = db().execute("INSERT INTO filiais (nome, sigla, cnpj, cidade, uf, ativa) VALUES (?,?,?,?,?,?)",
                       (limpar(d.get("nome")), limpar(d.get("sigla")), limpar(d.get("cnpj")),
                        limpar(d.get("cidade")), limpar(d.get("uf")), 1 if d.get("ativa", True) else 0))
    db().commit()
    return jsonify({"id": cur.lastrowid})


@app.put("/api/filiais/<int:id_>")
def filial_salvar(id_):
    d = request.get_json(force=True)
    if not limpar(d.get("nome")):
        return erro("Informe o nome da filial.")
    db().execute("UPDATE filiais SET nome=?, sigla=?, cnpj=?, cidade=?, uf=?, ativa=? WHERE id=?",
                 (limpar(d.get("nome")), limpar(d.get("sigla")), limpar(d.get("cnpj")),
                  limpar(d.get("cidade")), limpar(d.get("uf")), 1 if d.get("ativa", True) else 0, id_))
    db().commit()
    return jsonify({"ok": True})


@app.delete("/api/filiais/<int:id_>")
def filial_excluir(id_):
    n = linha("SELECT COUNT(*) AS n FROM funcionarios WHERE filial_id=?", (id_,))["n"]
    if n:
        return erro(f"A filial tem {n} funcionário(s) vinculados (inclusive desligados). Desative-a em vez de excluir.", 409)
    db().execute("DELETE FROM departamento_responsaveis WHERE filial_id=?", (id_,))
    db().execute("DELETE FROM filiais WHERE id=?", (id_,))
    db().commit()
    return jsonify({"ok": True})


# ---------------------------------------------------------------- departamentos
def listar_departamentos():
    deps = linhas("SELECT * FROM departamentos ORDER BY nome")
    resp = linhas("SELECT * FROM departamento_responsaveis")
    for d in deps:
        d["responsaveis"] = [{"filial_id": r["filial_id"], "funcionario_id": r["funcionario_id"]}
                             for r in resp if r["departamento_id"] == d["id"]]
    return deps


def salvar_responsaveis(dep_id, d):
    db().execute("DELETE FROM departamento_responsaveis WHERE departamento_id=?", (dep_id,))
    if d.get("responsavel_modo") == "por_filial":
        for r in d.get("responsaveis") or []:
            if r.get("filial_id") and r.get("funcionario_id"):
                db().execute("INSERT INTO departamento_responsaveis VALUES (?,?,?)",
                             (dep_id, int(r["filial_id"]), int(r["funcionario_id"])))


def dados_dep(d):
    modo = "por_filial" if d.get("responsavel_modo") == "por_filial" else "unico"
    return (limpar(d.get("nome")), limpar(d.get("sigla")), modo,
            limpar(d.get("responsavel_id")) if modo == "unico" else None,
            d.get("status") or "ativo", d.get("cor") or "#6366f1", limpar(d.get("descricao")))


@app.post("/api/departamentos")
def dep_criar():
    d = request.get_json(force=True)
    if not limpar(d.get("nome")):
        return erro("Informe o nome do departamento.")
    cur = db().execute("""INSERT INTO departamentos (nome, sigla, responsavel_modo, responsavel_id, status, cor, descricao)
                          VALUES (?,?,?,?,?,?,?)""", dados_dep(d))
    salvar_responsaveis(cur.lastrowid, d)
    db().commit()
    return jsonify({"id": cur.lastrowid})


@app.put("/api/departamentos/<int:id_>")
def dep_salvar(id_):
    d = request.get_json(force=True)
    if not limpar(d.get("nome")):
        return erro("Informe o nome do departamento.")
    db().execute("""UPDATE departamentos SET nome=?, sigla=?, responsavel_modo=?, responsavel_id=?, status=?, cor=?, descricao=?
                    WHERE id=?""", dados_dep(d) + (id_,))
    salvar_responsaveis(id_, d)
    db().commit()
    return jsonify({"ok": True})


@app.delete("/api/departamentos/<int:id_>")
def dep_excluir(id_):
    nf = linha("SELECT COUNT(*) AS n FROM funcionarios WHERE departamento_id=?", (id_,))["n"]
    nc = linha("SELECT COUNT(*) AS n FROM cargos WHERE departamento_id=?", (id_,))["n"]
    if nf or nc:
        return erro(f"Departamento em uso ({nf} funcionário(s), {nc} cargo(s)). Desative-o em vez de excluir.", 409)
    db().execute("DELETE FROM departamento_responsaveis WHERE departamento_id=?", (id_,))
    db().execute("DELETE FROM departamentos WHERE id=?", (id_,))
    db().commit()
    return jsonify({"ok": True})


# ---------------------------------------------------------------- cargos
CAMPOS_CARGO = ["codigo", "nome", "cbo", "departamento_id", "nivel", "salario_min", "salario_max",
                "carga_horaria", "status", "descricao", "requisitos", "responsabilidades"]


@app.post("/api/cargos")
def cargo_criar():
    d = request.get_json(force=True)
    if not limpar(d.get("nome")):
        return erro("Informe o nome do cargo.")
    vals = [limpar(d.get(c)) for c in CAMPOS_CARGO]
    vals[CAMPOS_CARGO.index("status")] = d.get("status") or "ativo"
    cur = db().execute(f"INSERT INTO cargos ({','.join(CAMPOS_CARGO)}) VALUES ({','.join('?' * len(CAMPOS_CARGO))})", vals)
    db().commit()
    return jsonify({"id": cur.lastrowid})


@app.put("/api/cargos/<int:id_>")
def cargo_salvar(id_):
    d = request.get_json(force=True)
    if not limpar(d.get("nome")):
        return erro("Informe o nome do cargo.")
    vals = [limpar(d.get(c)) for c in CAMPOS_CARGO]
    vals[CAMPOS_CARGO.index("status")] = d.get("status") or "ativo"
    db().execute(f"UPDATE cargos SET {','.join(c + '=?' for c in CAMPOS_CARGO)} WHERE id=?", vals + [id_])
    db().commit()
    return jsonify({"ok": True})


@app.delete("/api/cargos/<int:id_>")
def cargo_excluir(id_):
    n = linha("SELECT COUNT(*) AS n FROM funcionarios WHERE cargo_id=?", (id_,))["n"]
    if n:
        return erro(f"Cargo em uso por {n} funcionário(s). Desative-o em vez de excluir.", 409)
    db().execute("DELETE FROM cargos WHERE id=?", (id_,))
    db().commit()
    return jsonify({"ok": True})


# ---------------------------------------------------------------- funcionários
def listar_funcionarios():
    return linhas("""
        SELECT f.id, f.matricula, f.nome, f.cpf, f.status, f.filial_id, f.cargo_id, f.departamento_id,
               f.gestor_id, f.data_admissao, f.data_nascimento, f.tipo_contrato, f.salario, f.celular, f.email,
               f.afast_motivo, f.afast_inicio, f.afast_retorno, f.deslig_data, f.genero, f.foto,
               c.nome AS cargo_nome, d.nome AS departamento_nome, d.cor AS departamento_cor,
               fi.nome AS filial_nome, gg.nome AS gestor_nome
          FROM funcionarios f
          LEFT JOIN cargos c ON c.id=f.cargo_id
          LEFT JOIN departamentos d ON d.id=f.departamento_id
          LEFT JOIN filiais fi ON fi.id=f.filial_id
          LEFT JOIN funcionarios gg ON gg.id=f.gestor_id
         ORDER BY f.nome COLLATE NOCASE""")


@app.get("/api/funcionarios")
def func_lista():
    return jsonify(listar_funcionarios())


@app.get("/api/funcionarios/<int:id_>")
def func_obter(id_):
    f = linha("SELECT * FROM funcionarios WHERE id=?", (id_,))
    if not f:
        return erro("Funcionário não encontrado.", 404)
    contagem = {}
    for t in list(SUBS) + ["documentos"]:
        contagem[t] = linha(f"SELECT COUNT(*) AS n FROM {t} WHERE funcionario_id=?", (id_,))["n"]
    f["contagem"] = contagem
    return jsonify(f)


def checar_cpf(cpf, ignorar_id=None):
    if not cpf:
        return None
    if not cpf_valido(cpf):
        return "CPF inválido."
    outro = linha("SELECT id, nome, matricula FROM funcionarios WHERE REPLACE(REPLACE(cpf,'.',''),'-','')=? AND id!=?",
                  (so_digitos(cpf), ignorar_id or 0))
    if outro:
        return f"CPF já cadastrado para {outro['nome']} (matrícula {outro['matricula']})."
    return None


@app.post("/api/funcionarios")
def func_criar():
    d = request.get_json(force=True)
    if not limpar(d.get("nome")):
        return erro("Informe o nome completo.")
    if not d.get("filial_id"):
        return erro("Informe a filial.")
    msg = checar_cpf(d.get("cpf"))
    if msg:
        return erro(msg, 409)
    campos = CAMPOS_FUNC_CRIACAO
    vals = [limpar(d.get(c)) for c in campos]
    mat = proxima_matricula()
    cur = db().execute(
        f"INSERT INTO funcionarios (matricula, status, {','.join(campos)}) VALUES (?, 'ativo', {','.join('?' * len(campos))})",
        [mat] + vals)
    fid = cur.lastrowid
    cargo = nome_de("cargos", d.get("cargo_id"))
    filial = nome_de("filiais", d.get("filial_id"))
    registrar(fid, "admissao", "Admissão",
              f"{cargo or 'Sem cargo'} · {filial} · salário {moeda(limpar(d.get('salario')))}",
              data=limpar(d.get("data_admissao")))
    db().commit()
    return jsonify({"id": fid, "matricula": mat})


@app.put("/api/funcionarios/<int:id_>")
def func_salvar(id_):
    d = request.get_json(force=True)
    atual = linha("SELECT * FROM funcionarios WHERE id=?", (id_,))
    if not atual:
        return erro("Funcionário não encontrado.", 404)
    if not limpar(d.get("nome")):
        return erro("Informe o nome completo.")
    msg = checar_cpf(d.get("cpf"), id_)
    if msg:
        return erro(msg, 409)
    if d.get("gestor_id") and int(d["gestor_id"]) == id_:
        return erro("O funcionário não pode ser gestor de si mesmo.")
    novos = {c: limpar(d.get(c)) for c in CAMPOS_FUNC if c in d}
    db().execute(
        f"UPDATE funcionarios SET {','.join(c + '=?' for c in novos)}, atualizado_em=datetime('now','localtime') WHERE id=?",
        list(novos.values()) + [id_])
    # mudanças relevantes vão para a linha do tempo
    for campo, tabela, rotulo in (("departamento_id", "departamentos", "Departamento"), ("gestor_id", "funcionarios", "Gestor")):
        if campo in novos and str(novos[campo] or "") != str(atual[campo] or ""):
            registrar(id_, "alteracao", f"{rotulo} alterado",
                      f"{nome_de(tabela, atual[campo]) or '—'} → {nome_de(tabela, novos[campo]) or '—'}")
    db().commit()
    return jsonify({"ok": True})


@app.delete("/api/funcionarios/<int:id_>")
def func_excluir(id_):
    remover_foto(id_)
    for t in list(SUBS) + ["historico"]:
        db().execute(f"DELETE FROM {t} WHERE funcionario_id=?", (id_,))
    for doc in linhas("SELECT arquivo FROM documentos WHERE funcionario_id=?", (id_,)):
        try:
            os.remove(os.path.join(ANEXOS, doc["arquivo"]))
        except OSError:
            pass
    db().execute("DELETE FROM documentos WHERE funcionario_id=?", (id_,))
    db().execute("UPDATE funcionarios SET gestor_id=NULL WHERE gestor_id=?", (id_,))
    db().execute("UPDATE departamentos SET responsavel_id=NULL WHERE responsavel_id=?", (id_,))
    db().execute("DELETE FROM departamento_responsaveis WHERE funcionario_id=?", (id_,))
    db().execute("DELETE FROM funcionarios WHERE id=?", (id_,))
    db().commit()
    return jsonify({"ok": True})


# ---------------------------------------------------------------- ações (movimentações)
def func_ou_404(id_):
    f = linha("SELECT * FROM funcionarios WHERE id=?", (id_,))
    if not f:
        abort(404)
    return f


@app.post("/api/funcionarios/<int:id_>/transferir")
def func_transferir(id_):
    f = func_ou_404(id_)
    d = request.get_json(force=True)
    destino = d.get("filial_id")
    if not destino:
        return erro("Escolha a filial de destino.")
    if int(destino) == (f["filial_id"] or 0):
        return erro("O funcionário já está nessa filial.")
    sets = {"filial_id": int(destino)}
    extras = []
    if d.get("departamento_id") and str(d["departamento_id"]) != str(f["departamento_id"] or ""):
        sets["departamento_id"] = int(d["departamento_id"])
        extras.append(f"departamento {nome_de('departamentos', d['departamento_id'])}")
    if "gestor_id" in d and str(d.get("gestor_id") or "") != str(f["gestor_id"] or ""):
        sets["gestor_id"] = limpar(d.get("gestor_id"))
        extras.append(f"gestor {nome_de('funcionarios', d.get('gestor_id')) or '—'}")
    db().execute(f"UPDATE funcionarios SET {','.join(k + '=?' for k in sets)}, atualizado_em=datetime('now','localtime') WHERE id=?",
                 list(sets.values()) + [id_])
    desc = f"{nome_de('filiais', f['filial_id']) or '—'} → {nome_de('filiais', destino)}"
    if extras:
        desc += " · " + ", ".join(extras)
    if limpar(d.get("motivo")):
        desc += f"\nMotivo: {d['motivo'].strip()}"
    registrar(id_, "transferencia", "Transferência de filial", desc, data=limpar(d.get("data")),
              dados={"de": f["filial_id"], "para": int(destino)})
    db().commit()
    return jsonify({"ok": True})


@app.post("/api/funcionarios/<int:id_>/movimentar")
def func_movimentar(id_):
    """Promoção, reajuste, mérito ou enquadramento: muda cargo e/ou salário."""
    f = func_ou_404(id_)
    d = request.get_json(force=True)
    tipo = d.get("tipo") or "promocao"
    cargo = limpar(d.get("cargo_id")) or f["cargo_id"]
    salario = limpar(d.get("salario"))
    salario = float(salario) if salario not in (None, "") else f["salario"]
    if str(cargo or "") == str(f["cargo_id"] or "") and (salario or 0) == (f["salario"] or 0):
        return erro("Nada mudou: altere o cargo ou o salário.")
    sets = {"cargo_id": cargo, "salario": salario}
    if d.get("departamento_id"):
        sets["departamento_id"] = int(d["departamento_id"])
    db().execute(f"UPDATE funcionarios SET {','.join(k + '=?' for k in sets)}, atualizado_em=datetime('now','localtime') WHERE id=?",
                 list(sets.values()) + [id_])
    partes = []
    if str(cargo or "") != str(f["cargo_id"] or ""):
        partes.append(f"Cargo: {nome_de('cargos', f['cargo_id']) or '—'} → {nome_de('cargos', cargo)}")
    if (salario or 0) != (f["salario"] or 0):
        pct = ""
        if f["salario"]:
            pct = f" ({(salario / f['salario'] - 1) * 100:+.1f}%)".replace(".", ",")
        partes.append(f"Salário: {moeda(f['salario'])} → {moeda(salario)}{pct}")
    if limpar(d.get("motivo")):
        partes.append(f"Motivo: {d['motivo'].strip()}")
    titulos = {"promocao": "Promoção", "reajuste": "Reajuste salarial", "merito": "Aumento por mérito",
               "enquadramento": "Enquadramento", "rebaixamento": "Mudança de cargo"}
    registrar(id_, tipo, titulos.get(tipo, "Movimentação"), "\n".join(partes), data=limpar(d.get("data")),
              dados={"cargo_de": f["cargo_id"], "cargo_para": cargo, "salario_de": f["salario"], "salario_para": salario})
    db().commit()
    return jsonify({"ok": True})


@app.post("/api/funcionarios/<int:id_>/afastar")
def func_afastar(id_):
    f = func_ou_404(id_)
    d = request.get_json(force=True)
    if f["status"] == "desligado":
        return erro("Funcionário desligado não pode ser afastado.")
    if not limpar(d.get("motivo")):
        return erro("Informe o motivo do afastamento.")
    inicio = limpar(d.get("inicio")) or hoje()
    db().execute("UPDATE funcionarios SET status='afastado', afast_motivo=?, afast_inicio=?, afast_retorno=? WHERE id=?",
                 (limpar(d.get("motivo")), inicio, limpar(d.get("retorno")), id_))
    desc = d["motivo"].strip()
    if limpar(d.get("retorno")):
        desc += f" · previsão de retorno {datetime.fromisoformat(d['retorno']).strftime('%d/%m/%Y')}"
    if limpar(d.get("observacoes")):
        desc += "\n" + d["observacoes"].strip()
    registrar(id_, "afastamento", "Afastamento", desc, data=inicio)
    db().commit()
    return jsonify({"ok": True})


@app.post("/api/funcionarios/<int:id_>/retornar")
def func_retornar(id_):
    f = func_ou_404(id_)
    d = request.get_json(force=True)
    if f["status"] != "afastado":
        return erro("O funcionário não está afastado.")
    db().execute("UPDATE funcionarios SET status='ativo', afast_motivo=NULL, afast_inicio=NULL, afast_retorno=NULL WHERE id=?", (id_,))
    registrar(id_, "retorno", "Retorno ao trabalho",
              f"Afastado desde {f['afast_inicio'] or '—'} ({f['afast_motivo'] or 'sem motivo'})"
              + (f"\n{d['observacoes'].strip()}" if limpar(d.get("observacoes")) else ""),
              data=limpar(d.get("data")))
    db().commit()
    return jsonify({"ok": True})


@app.post("/api/funcionarios/<int:id_>/desligar")
def func_desligar(id_):
    f = func_ou_404(id_)
    d = request.get_json(force=True)
    if not limpar(d.get("deslig_data")) or not limpar(d.get("deslig_tipo")):
        return erro("Informe a data e o tipo do desligamento.")
    campos = ["deslig_data", "deslig_tipo", "deslig_aviso", "deslig_motivo", "deslig_recontratar", "deslig_obs"]
    db().execute(f"UPDATE funcionarios SET status='desligado', {','.join(c + '=?' for c in campos)}, "
                 "afast_motivo=NULL, afast_inicio=NULL, afast_retorno=NULL WHERE id=?",
                 [limpar(d.get(c)) for c in campos] + [id_])
    ja = f["status"] == "desligado"
    desc = d["deslig_tipo"]
    if limpar(d.get("deslig_aviso")):
        desc += f" · aviso {d['deslig_aviso']}"
    if limpar(d.get("deslig_motivo")):
        desc += f"\nMotivo: {d['deslig_motivo'].strip()}"
    registrar(id_, "desligamento", "Dados do desligamento atualizados" if ja else "Desligamento", desc,
              data=limpar(d.get("deslig_data")))
    # deixa de ser gestor/responsável
    if not ja:
        db().execute("UPDATE departamentos SET responsavel_id=NULL WHERE responsavel_id=?", (id_,))
        db().execute("DELETE FROM departamento_responsaveis WHERE funcionario_id=?", (id_,))
    db().commit()
    return jsonify({"ok": True})


@app.post("/api/funcionarios/<int:id_>/reativar")
def func_reativar(id_):
    f = func_ou_404(id_)
    d = request.get_json(force=True)
    if f["status"] != "desligado":
        return erro("O funcionário não está desligado.")
    readmissao = bool(d.get("readmissao"))
    sets = "status='ativo', deslig_data=NULL, deslig_tipo=NULL, deslig_aviso=NULL, deslig_motivo=NULL, deslig_recontratar=NULL, deslig_obs=NULL"
    args = []
    if readmissao and limpar(d.get("data")):
        sets += ", data_admissao=?"
        args.append(d["data"])
    db().execute(f"UPDATE funcionarios SET {sets} WHERE id=?", args + [id_])
    registrar(id_, "reativacao", "Readmissão" if readmissao else "Desligamento cancelado",
              limpar(d.get("observacoes")), data=limpar(d.get("data")))
    db().commit()
    return jsonify({"ok": True})


# ---------------------------------------------------------------- sub-cadastros
@app.get("/api/funcionarios/<int:id_>/<sub>")
def sub_lista(id_, sub):
    if sub not in SUBS and sub != "documentos":
        abort(404)
    if sub == "documentos":
        return jsonify(linhas("SELECT * FROM documentos WHERE funcionario_id=? ORDER BY criado_em DESC", (id_,)))
    return jsonify(linhas(f"""SELECT s.*, doc.nome_original AS documento_nome, doc.mime AS documento_mime
                              FROM {sub} s LEFT JOIN documentos doc ON doc.id=s.documento_id
                              WHERE s.funcionario_id=? ORDER BY {SUB_ORDEM[sub]}, s.id DESC""", (id_,)))


@app.post("/api/funcionarios/<int:id_>/<sub>")
def sub_criar(id_, sub):
    if sub not in SUBS:
        abort(404)
    func_ou_404(id_)
    d = request.get_json(force=True)
    cols = SUBS[sub]
    cur = db().execute(f"INSERT INTO {sub} (funcionario_id, {','.join(cols)}) VALUES (?, {','.join('?' * len(cols))})",
                       [id_] + [limpar(d.get(c)) for c in cols])
    db().commit()
    return jsonify({"id": cur.lastrowid})


@app.put("/api/<sub>/<int:rid>")
def sub_salvar(sub, rid):
    if sub not in SUBS:
        abort(404)
    d = request.get_json(force=True)
    cols = SUBS[sub]
    db().execute(f"UPDATE {sub} SET {','.join(c + '=?' for c in cols)} WHERE id=?",
                 [limpar(d.get(c)) for c in cols] + [rid])
    db().commit()
    return jsonify({"ok": True})


@app.delete("/api/<sub>/<int:rid>")
def sub_excluir(sub, rid):
    if sub not in SUBS:
        abort(404)
    db().execute(f"DELETE FROM {sub} WHERE id=?", (rid,))
    db().commit()
    return jsonify({"ok": True})


# ---------------------------------------------------------------- documentos
@app.post("/api/funcionarios/<int:id_>/documentos")
def doc_enviar(id_):
    func_ou_404(id_)
    arq = request.files.get("arquivo")
    if not arq or not arq.filename:
        return erro("Escolha um arquivo.")
    os.makedirs(ANEXOS, exist_ok=True)
    ext = os.path.splitext(arq.filename)[1].lower()[:10]
    nome_disco = f"{uuid.uuid4().hex}{ext}"
    caminho = os.path.join(ANEXOS, nome_disco)
    arq.save(caminho)
    f = request.form
    cur = db().execute("""INSERT INTO documentos (funcionario_id, categoria, nome, arquivo, nome_original, mime, tamanho, validade, observacoes)
                          VALUES (?,?,?,?,?,?,?,?,?)""",
                       (id_, limpar(f.get("categoria")) or "Outros", limpar(f.get("nome")) or arq.filename, nome_disco,
                        arq.filename, arq.mimetype, os.path.getsize(caminho), limpar(f.get("validade")),
                        limpar(f.get("observacoes"))))
    db().commit()
    return jsonify({"id": cur.lastrowid})


@app.put("/api/documentos/<int:did>")
def doc_salvar(did):
    d = request.get_json(force=True)
    db().execute("UPDATE documentos SET categoria=?, nome=?, validade=?, observacoes=? WHERE id=?",
                 (limpar(d.get("categoria")), limpar(d.get("nome")), limpar(d.get("validade")), limpar(d.get("observacoes")), did))
    db().commit()
    return jsonify({"ok": True})


@app.get("/api/documentos/<int:did>/arquivo")
def doc_arquivo(did):
    doc = linha("SELECT * FROM documentos WHERE id=?", (did,))
    if not doc:
        abort(404)
    caminho = os.path.join(ANEXOS, doc["arquivo"])
    if not os.path.exists(caminho):
        abort(404)
    baixar = request.args.get("baixar") == "1"
    return send_file(caminho, mimetype=doc["mime"] or None, as_attachment=baixar,
                     download_name=doc["nome_original"] or doc["arquivo"])


@app.delete("/api/documentos/<int:did>")
def doc_excluir(did):
    doc = linha("SELECT * FROM documentos WHERE id=?", (did,))
    if doc:
        try:
            os.remove(os.path.join(ANEXOS, doc["arquivo"]))
        except OSError:
            pass
        for t in SUBS:
            if "documento_id" in SUBS[t]:
                db().execute(f"UPDATE {t} SET documento_id=NULL WHERE documento_id=?", (did,))
        db().execute("DELETE FROM documentos WHERE id=?", (did,))
        db().commit()
    return jsonify({"ok": True})


# ---------------------------------------------------------------- foto de perfil
TIPOS_FOTO = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


def remover_foto(id_):
    r = linha("SELECT foto FROM funcionarios WHERE id=?", (id_,))
    if r and r["foto"]:
        try:
            os.remove(os.path.join(FOTOS, r["foto"]))
        except OSError:
            pass


@app.post("/api/funcionarios/<int:id_>/foto")
def foto_enviar(id_):
    func_ou_404(id_)
    arq = request.files.get("foto")
    if not arq or arq.mimetype not in TIPOS_FOTO:
        return erro("Envie uma imagem JPG, PNG ou WEBP.")
    os.makedirs(FOTOS, exist_ok=True)
    nome = f"{id_}-{uuid.uuid4().hex[:10]}{TIPOS_FOTO[arq.mimetype]}"
    arq.save(os.path.join(FOTOS, nome))
    remover_foto(id_)
    db().execute("UPDATE funcionarios SET foto=? WHERE id=?", (nome, id_))
    db().commit()
    return jsonify({"foto": nome})


@app.delete("/api/funcionarios/<int:id_>/foto")
def foto_excluir(id_):
    remover_foto(id_)
    db().execute("UPDATE funcionarios SET foto=NULL WHERE id=?", (id_,))
    db().commit()
    return jsonify({"ok": True})


@app.get("/api/fotos/<nome>")
def foto_arquivo(nome):
    # o nome muda a cada troca de foto, então pode ficar em cache por muito tempo
    resp = send_from_directory(FOTOS, os.path.basename(nome), max_age=31536000)
    return resp


# ---------------------------------------------------------------- atestados (visão geral)
@app.get("/api/atestados")
def atestados_todos():
    """Todos os atestados com os dados do funcionário, para a tela de atestados e o dashboard."""
    return jsonify(linhas("""
        SELECT a.*, f.nome, f.matricula, f.foto, f.status, f.genero, f.data_nascimento,
               f.filial_id, f.departamento_id, f.cargo_id,
               fi.nome AS filial_nome, d.nome AS departamento_nome, d.cor AS departamento_cor, c.nome AS cargo_nome,
               doc.nome_original AS documento_nome, doc.mime AS documento_mime
          FROM atestados a
          JOIN funcionarios f ON f.id=a.funcionario_id
          LEFT JOIN filiais fi ON fi.id=f.filial_id
          LEFT JOIN departamentos d ON d.id=f.departamento_id
          LEFT JOIN cargos c ON c.id=f.cargo_id
          LEFT JOIN documentos doc ON doc.id=a.documento_id
         ORDER BY a.data_inicio DESC, a.id DESC"""))


# ---------------------------------------------------------------- linha do tempo
@app.get("/api/funcionarios/<int:id_>/linha-do-tempo")
def linha_do_tempo(id_):
    ev = []
    for h in linhas("SELECT * FROM historico WHERE funcionario_id=?", (id_,)):
        ev.append({"data": h["data"], "tipo": h["tipo"], "titulo": h["titulo"], "descricao": h["descricao"],
                   "criado_em": h["criado_em"]})
    for a in linhas("SELECT * FROM advertencias WHERE funcionario_id=?", (id_,)):
        desc = a["motivo"] or ""
        if a["dias_suspensao"]:
            desc += f" · {a['dias_suspensao']} dia(s) de suspensão"
        ev.append({"data": a["data"], "tipo": "advertencia", "titulo": a["tipo"] or "Advertência", "descricao": desc,
                   "criado_em": a["criado_em"], "aba": "advertencias"})
    for a in linhas("SELECT * FROM atestados WHERE funcionario_id=?", (id_,)):
        ev.append({"data": a["data_inicio"], "tipo": "atestado", "titulo": f"Atestado · {a['dias'] or '?'} dia(s)",
                   "descricao": " · ".join(x for x in (a["tipo"], a["cid"] and f"CID {a['cid']}") if x),
                   "criado_em": a["criado_em"], "aba": "atestados"})
    for a in linhas("SELECT * FROM epis WHERE funcionario_id=?", (id_,)):
        ev.append({"data": a["data_entrega"], "tipo": "epi", "titulo": f"Entrega de EPI · {a['item']}",
                   "descricao": f"{a['quantidade'] or 1} un." + (f" · CA {a['ca']}" if a["ca"] else ""),
                   "criado_em": a["criado_em"], "aba": "epi"})
    for a in linhas("SELECT * FROM desenvolvimento WHERE funcionario_id=?", (id_,)):
        ev.append({"data": a["data"], "tipo": "desenvolvimento", "titulo": f"{a['tipo'] or 'Desenvolvimento'} · {a['titulo']}",
                   "descricao": " · ".join(x for x in (a["instituicao"], a["resultado"]) if x),
                   "criado_em": a["criado_em"], "aba": "desenvolvimento"})
    ev.sort(key=lambda e: ((e["data"] or e["criado_em"] or "")[:10], e["criado_em"] or ""), reverse=True)
    return jsonify(ev)


# ---------------------------------------------------------------- painel
@app.get("/api/painel")
def painel():
    filial = request.args.get("filial")
    filtro, args = ("", ())
    if filial:
        filtro, args = (" AND f.filial_id=?", (int(filial),))
    ano = str(date.today().year)
    mes = date.today().strftime("%m")
    ym = date.today().strftime("%Y-%m")

    def n(sql, extra=()):
        return linha(f"SELECT COUNT(*) AS n FROM funcionarios f WHERE 1=1 {filtro} AND {sql}", args + extra)["n"]

    kpis = {
        "ativos": n("f.status='ativo'"),
        "afastados": n("f.status='afastado'"),
        "desligados_ano": n("f.status='desligado' AND substr(f.deslig_data,1,4)=?", (ano,)),
        "admissoes_mes": n("substr(f.data_admissao,1,7)=?", (ym,)),
        "folha": linha(f"SELECT COALESCE(SUM(salario),0) AS s FROM funcionarios f WHERE status!='desligado' {filtro}", args)["s"],
    }
    por_dep = linhas(f"""SELECT d.id, d.nome, d.cor, COUNT(f.id) AS n FROM funcionarios f
                          JOIN departamentos d ON d.id=f.departamento_id
                          WHERE f.status!='desligado' {filtro} GROUP BY d.id ORDER BY n DESC""", args)
    por_filial = linhas("""SELECT fi.id, fi.nome, COUNT(f.id) AS n FROM filiais fi
                           LEFT JOIN funcionarios f ON f.filial_id=fi.id AND f.status!='desligado'
                           WHERE fi.ativa=1 GROUP BY fi.id ORDER BY n DESC""")
    aniversariantes = linhas(f"""SELECT f.id, f.nome, f.data_nascimento, fi.nome AS filial_nome FROM funcionarios f
                                 LEFT JOIN filiais fi ON fi.id=f.filial_id
                                 WHERE f.status!='desligado' AND substr(f.data_nascimento,6,2)=? {filtro}
                                 ORDER BY substr(f.data_nascimento,9,2)""", (mes,) + args)
    afastados = linhas(f"""SELECT f.id, f.nome, f.afast_motivo, f.afast_inicio, f.afast_retorno FROM funcionarios f
                           WHERE f.status='afastado' {filtro} ORDER BY f.afast_retorno""", args)
    experiencia = linhas(f"""SELECT f.id, f.nome, f.data_admissao, f.tipo_contrato, fi.nome AS filial_nome FROM funcionarios f
                             LEFT JOIN filiais fi ON fi.id=f.filial_id
                             WHERE f.status='ativo' AND f.tipo_contrato LIKE 'Experi%' {filtro}""", args)
    epis = linhas(f"""SELECT e.item, e.data_troca, f.id, f.nome FROM epis e JOIN funcionarios f ON f.id=e.funcionario_id
                      WHERE f.status!='desligado' AND e.data_devolucao IS NULL AND e.data_troca IS NOT NULL
                        AND e.data_troca <= date('now','localtime','+15 day') {filtro} ORDER BY e.data_troca""", args)
    docs = linhas(f"""SELECT dc.nome AS doc, dc.validade, f.id, f.nome FROM documentos dc JOIN funcionarios f ON f.id=dc.funcionario_id
                      WHERE f.status!='desligado' AND dc.validade IS NOT NULL
                        AND dc.validade <= date('now','localtime','+30 day') {filtro} ORDER BY dc.validade""", args)
    atestados = linhas(f"""SELECT a.data_inicio, a.dias, a.tipo, f.id, f.nome FROM atestados a JOIN funcionarios f ON f.id=a.funcionario_id
                           WHERE a.data_inicio >= date('now','localtime','-30 day') {filtro} ORDER BY a.data_inicio DESC LIMIT 8""", args)
    movimentos = linhas(f"""SELECT h.*, f.nome FROM historico h JOIN funcionarios f ON f.id=h.funcionario_id
                            WHERE 1=1 {filtro} ORDER BY h.criado_em DESC, h.id DESC LIMIT 12""", args)
    return jsonify({"kpis": kpis, "por_dep": por_dep, "por_filial": por_filial, "aniversariantes": aniversariantes,
                    "afastados": afastados, "experiencia": experiencia, "epis": epis, "docs": docs,
                    "atestados": atestados, "movimentos": movimentos})


# ---------------------------------------------------------------- inicialização
def fazer_backup():
    if not os.path.exists(DB_PATH):
        return
    os.makedirs(BACKUPS, exist_ok=True)
    destino = os.path.join(BACKUPS, f"rh-{date.today().isoformat()}.db")
    if not os.path.exists(destino):
        src = sqlite3.connect(DB_PATH)
        dst = sqlite3.connect(destino)
        src.backup(dst)
        src.close()
        dst.close()
    antigos = sorted(f for f in os.listdir(BACKUPS) if f.startswith("rh-") and f.endswith(".db"))
    for f in antigos[:-BACKUP_DIAS]:
        os.remove(os.path.join(BACKUPS, f))


def iniciar_banco():
    os.makedirs(DADOS, exist_ok=True)
    os.makedirs(ANEXOS, exist_ok=True)
    os.makedirs(FOTOS, exist_ok=True)
    novo = not os.path.exists(DB_PATH)
    con = conectar()
    con.executescript(SCHEMA)
    # migrações simples para bancos criados por versões anteriores
    colunas = {r[1] for r in con.execute("PRAGMA table_info(funcionarios)")}
    if "foto" not in colunas:
        con.execute("ALTER TABLE funcionarios ADD COLUMN foto TEXT")
    con.commit()
    con.close()
    if novo:
        import seed
        seed.popular(DB_PATH, exemplos=EXEMPLOS)
    fazer_backup()


def porta_livre(host, porta):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind((host, porta))
            return True
        except OSError:
            return False


if __name__ == "__main__":
    producao = "--producao" in sys.argv
    host = "0.0.0.0" if producao else "127.0.0.1"
    if not porta_livre(host, PORT):
        print(f"A porta {PORT} já está em uso. O Sistema de RH não foi iniciado.")
        sys.exit(3)
    iniciar_banco()
    if producao:
        from waitress import serve
        print(f"Sistema de RH em http://{socket.gethostname()}:{PORT}")
        serve(app, host=host, port=PORT, threads=8)
    else:
        print(f"Sistema de RH em http://localhost:{PORT}")
        app.run(host=host, port=PORT, debug=False)
