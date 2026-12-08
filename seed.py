"""
Dados iniciais do Sistema de RH.

Sempre cria as filiais. Com exemplos=True (padrão) também cria departamentos,
cargos e funcionários fictícios para testar o sistema. Para começar vazio,
coloque DADOS_EXEMPLO=0 no .env antes da primeira execução (ou apague a pasta
dados/ e rode de novo).
"""
import random
import sqlite3
from datetime import date, timedelta

FILIAIS = [
    ("Parque Dez", "PDZ", "Manaus", "AM"),
    ("Ponta Negra", "PNG", "Manaus", "AM"),
    ("Morada do Sol", "MSL", "Manaus", "AM"),
    ("Monte das Oliveiras", "MOL", "Manaus", "AM"),
    ("Centro de Distribuição", "CD", "Manaus", "AM"),
]

DEPARTAMENTOS = [
    ("Administrativo", "ADM", "#6366f1", "Rotinas administrativas, compras e apoio à gerência."),
    ("Financeiro", "FIN", "#10b981", "Contas a pagar e receber, tesouraria e conciliações."),
    ("Recursos Humanos", "RH", "#ec4899", "Admissão, folha, benefícios e desenvolvimento de pessoas."),
    ("Operações de Loja", "OPL", "#f59e0b", "Atendimento, frente de caixa e reposição."),
    ("Logística", "LOG", "#0ea5e9", "Recebimento, armazenagem e expedição de mercadorias."),
    ("Faturamento", "FAT", "#8b5cf6", "Entrada de notas, custos e escrituração fiscal."),
    ("Açougue", "ACG", "#ef4444", "Manipulação, corte e exposição de carnes."),
]

# (codigo, nome, cbo, departamento, nivel, min, max, carga, requisitos, responsabilidades)
CARGOS = [
    ("ADM-01", "Assistente Administrativo", "4110-10", "ADM", "Júnior", 1800, 2600, 44,
     "Ensino médio completo; pacote Office.", "Organizar documentos, apoiar a gerência, controlar agendas."),
    ("ADM-02", "Gerente de Loja", "1414-10", "OPL", "Gerência", 5500, 9000, 44,
     "Superior completo ou cursando; experiência em varejo.", "Gerir equipe, metas, estoque e atendimento da loja."),
    ("FIN-01", "Analista Financeiro", "2522-10", "FIN", "Pleno", 3500, 5200, 44,
     "Superior em Administração/Contábeis.", "Conciliações, fluxo de caixa e contas a pagar."),
    ("RH-01", "Analista de RH", "2524-05", "RH", "Pleno", 3200, 4800, 44,
     "Superior em RH/Psicologia/Administração.", "Admissões, desligamentos, folha e treinamentos."),
    ("OPL-01", "Operador de Caixa", "4211-25", "OPL", "Operacional", 1520, 1900, 44,
     "Ensino médio completo.", "Registrar vendas, receber pagamentos e fechar caixa."),
    ("OPL-02", "Repositor", "5211-25", "OPL", "Operacional", 1520, 1800, 44,
     "Ensino fundamental completo.", "Abastecer gôndolas, conferir validade e precificação."),
    ("OPL-03", "Fiscal de Caixa", "4211-25", "OPL", "Supervisão", 2100, 2700, 44,
     "Experiência como operador de caixa.", "Supervisionar frente de caixa, sangrias e liberações."),
    ("LOG-01", "Conferente", "4141-05", "LOG", "Operacional", 1800, 2300, 44,
     "Ensino médio completo.", "Conferir cargas recebidas e expedidas."),
    ("LOG-02", "Operador de Empilhadeira", "7822-20", "LOG", "Operacional", 2000, 2600, 44,
     "Curso de operador de empilhadeira (NR-11).", "Movimentar paletes e organizar o armazém."),
    ("FAT-01", "Faturista", "4141-15", "FAT", "Júnior", 2000, 2800, 44,
     "Ensino médio; noções de nota fiscal.", "Lançar notas de entrada e conferir custos."),
    ("ACG-01", "Açougueiro", "8485-10", "ACG", "Operacional", 1900, 2600, 44,
     "Experiência em cortes; curso de manipulação de alimentos.", "Cortar, porcionar e expor carnes."),
]

NOMES_F = ["Ana", "Beatriz", "Camila", "Daniela", "Eduarda", "Fernanda", "Gabriela", "Helena", "Isabela", "Juliana",
           "Larissa", "Mariana", "Natália", "Patrícia", "Raquel", "Sabrina", "Tatiane", "Vanessa"]
NOMES_M = ["André", "Bruno", "Carlos", "Diego", "Eduardo", "Felipe", "Gustavo", "Henrique", "Igor", "João",
           "Lucas", "Marcos", "Nelson", "Otávio", "Paulo", "Rafael", "Samuel", "Thiago"]
SOBRENOMES = ["Silva", "Souza", "Oliveira", "Santos", "Lima", "Pereira", "Costa", "Ferreira", "Almeida", "Nascimento",
              "Araújo", "Barbosa", "Cardoso", "Rocha", "Moura", "Teixeira", "Mendes", "Freitas"]
BAIRROS = ["Parque Dez de Novembro", "Ponta Negra", "Cidade Nova", "Flores", "Aleixo", "Adrianópolis", "Japiim", "Coroado"]
BANCOS = ["001 - Banco do Brasil", "104 - Caixa Econômica Federal", "237 - Bradesco", "341 - Itaú Unibanco",
          "260 - Nubank", "033 - Santander"]


def gerar_cpf(rnd):
    n = [rnd.randint(0, 9) for _ in range(9)]
    for k in (10, 11):
        s = sum(v * (k - i) for i, v in enumerate(n))
        n.append((s * 10) % 11 % 10)
    d = "".join(map(str, n))
    return f"{d[:3]}.{d[3:6]}.{d[6:9]}-{d[9:]}"


# (CID, tipo, faixa de dias, peso) — perfil típico de varejo
CIDS = [
    ("J11", "Doença", (1, 3), 14), ("J06", "Doença", (1, 3), 10), ("A09", "Doença", (1, 2), 9), ("R51", "Doença", (1, 1), 7),
    ("K29", "Doença", (1, 2), 4), ("M54", "Doença", (2, 7), 9), ("M75", "Doença", (3, 10), 3), ("M65", "Doença", (2, 5), 2),
    ("F41", "Doença", (3, 15), 4), ("F32", "Doença", (7, 30), 2), ("S61", "Acidente de trabalho", (3, 12), 3),
    ("S93", "Acidente fora do trabalho", (5, 20), 2), ("H10", "Doença", (1, 3), 3), ("N39", "Doença", (1, 3), 3),
    ("Z00", "Consulta / exame (horas)", (1, 1), 6), ("K08", "Odontológico", (1, 2), 5), ("O26", "Gestação / pré-natal", (1, 2), 2),
    (None, "Acompanhamento de familiar", (1, 2), 5), (None, "Doença", (1, 2), 4),
]
MEDICOS = [("Dra. Ana Paula Lins", "AM-4521"), ("Dr. Ricardo Nogueira", "AM-3307"), ("Dra. Cláudia Matos", "AM-6110"),
           ("Dr. Fernando Abreu", "AM-2984"), ("UPA Campos Sales", None), ("Hospital 28 de Agosto", None)]


def gerar_atestados(cur, rnd, hoje, de=420, ate=0, quantidade=170):
    """Cerca de 14 meses de atestados com padrões reconhecíveis: mais às segundas, pico no inverno amazônico
    (jan–abr, gripes), Operações de Loja concentrando, alguns funcionários com faltas curtas frequentes."""
    funcs = [r for r in cur.execute("SELECT id, data_admissao, status, deslig_data FROM funcionarios")]
    frequentes = [f[0] for f in funcs[3:6]]
    cids = [c for c in CIDS for _ in range(c[3])]
    inicio = hoje - timedelta(days=de)
    for _ in range(quantidade):
        fid, adm, status, deslig = rnd.choice(funcs + [f for f in funcs if f[0] in frequentes] * 4)
        cid, tipo, (dmin, dmax), _p = rnd.choice(cids)
        for _t in range(20):
            d = inicio + timedelta(days=rnd.randint(0, de - ate))
            peso = {0: 1.0, 1: .55, 2: .5, 3: .5, 4: .75, 5: .45, 6: .12}[d.weekday()]
            if d.month in (1, 2, 3, 4):
                peso *= 1.3
            if rnd.random() < peso and d.isoformat() >= adm and d <= hoje and (not deslig or d.isoformat() <= deslig):
                break
        else:
            continue
        dias = rnd.randint(dmin, dmax)
        med = rnd.choice(MEDICOS)
        cur.execute("INSERT INTO atestados (funcionario_id, data_inicio, dias, tipo, cid, medico, crm) VALUES (?,?,?,?,?,?,?)",
                    (fid, d.isoformat(), dias, tipo, cid, med[0], med[1]))


def popular(db_path, exemplos=True):
    con = sqlite3.connect(db_path)
    cur = con.cursor()
    for nome, sigla, cidade, uf in FILIAIS:
        cur.execute("INSERT INTO filiais (nome, sigla, cidade, uf) VALUES (?,?,?,?)", (nome, sigla, cidade, uf))
    if not exemplos:
        con.commit()
        con.close()
        return

    rnd = random.Random(42)
    hoje = date.today()
    dep_id = {}
    for nome, sigla, cor, desc in DEPARTAMENTOS:
        cur.execute("INSERT INTO departamentos (nome, sigla, cor, descricao) VALUES (?,?,?,?)", (nome, sigla, cor, desc))
        dep_id[sigla] = cur.lastrowid
    cargo_info = {}
    for c in CARGOS:
        cur.execute("""INSERT INTO cargos (codigo, nome, cbo, departamento_id, nivel, salario_min, salario_max, carga_horaria,
                       requisitos, responsabilidades, descricao) VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                    (c[0], c[1], c[2], dep_id[c[3]], c[4], c[5], c[6], c[7], c[8], c[9], f"{c[1]} — {c[4].lower()}."))
        cargo_info[c[0]] = (cur.lastrowid, dep_id[c[3]], c[5], c[6])

    # distribuição por filial
    plano = {
        1: ["ADM-02", "OPL-03", "OPL-01", "OPL-01", "OPL-01", "OPL-02", "OPL-02", "ACG-01", "ADM-01"],
        2: ["ADM-02", "OPL-03", "OPL-01", "OPL-01", "OPL-02", "OPL-02", "ACG-01"],
        3: ["ADM-02", "OPL-01", "OPL-01", "OPL-01", "OPL-02", "ACG-01"],
        4: ["ADM-02", "OPL-01", "OPL-01", "OPL-02", "OPL-02"],
        5: ["LOG-01", "LOG-01", "LOG-02", "LOG-02", "FAT-01", "FAT-01", "FIN-01", "RH-01", "ADM-01"],
    }
    usados = set()
    mat = 0
    gerentes = {}
    for filial, cargos in plano.items():
        for cod in cargos:
            cid, did, smin, smax = cargo_info[cod]
            fem = rnd.random() < 0.5
            while True:
                nome = f"{rnd.choice(NOMES_F if fem else NOMES_M)} {rnd.choice(SOBRENOMES)} {rnd.choice(SOBRENOMES)}"
                if nome not in usados:
                    usados.add(nome)
                    break
            mat += 1
            adm = hoje - timedelta(days=rnd.randint(20, 2600))
            nasc = date(rnd.randint(1970, 2004), rnd.randint(1, 12), rnd.randint(1, 28))
            if rnd.random() < 0.15:
                nasc = nasc.replace(month=hoje.month)
            contrato = "Experiência (45+45 dias)" if (hoje - adm).days < 90 else "CLT — prazo indeterminado"
            salario = round(rnd.uniform(smin, (smin + smax) / 2) / 10) * 10
            primeiro = nome.split()[0].lower().replace("é", "e").replace("ã", "a").replace("á", "a").replace("í", "i").replace("ô", "o").replace("ú", "u")
            cur.execute("""INSERT INTO funcionarios (matricula, nome, cpf, rg, data_nascimento, genero, estado_civil, nacionalidade,
                           filial_id, cargo_id, departamento_id, gestor_id, data_admissao, tipo_contrato, jornada, salario, status,
                           cep, logradouro, numero, bairro, cidade, uf, email, celular, banco, tipo_conta, agencia, conta, pix_tipo, pix_chave)
                           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                        (str(mat).zfill(5), nome, gerar_cpf(rnd), str(rnd.randint(1000000, 9999999)), nasc.isoformat(),
                         "Feminino" if fem else "Masculino", rnd.choice(["Solteiro(a)", "Casado(a)", "União estável", "Divorciado(a)"]),
                         "Brasileira", filial, cid, did, gerentes.get(filial), adm.isoformat(), contrato,
                         "44h semanais — 6x1", salario, "ativo", "69000-000", "Rua " + rnd.choice(SOBRENOMES),
                         str(rnd.randint(10, 999)), rnd.choice(BAIRROS), "Manaus", "AM",
                         f"{primeiro}.{mat}@exemplo.com", f"(92) 9{rnd.randint(8000, 9999)}-{rnd.randint(1000, 9999)}",
                         rnd.choice(BANCOS), "Corrente", str(rnd.randint(1000, 4999)), f"{rnd.randint(10000, 99999)}-{rnd.randint(0, 9)}",
                         "CPF", None))
            fid = cur.lastrowid
            if cod == "ADM-02":
                gerentes[filial] = fid
            cur.execute("INSERT INTO historico (funcionario_id, data, tipo, titulo, descricao) VALUES (?,?,?,?,?)",
                        (fid, adm.isoformat(), "admissao", "Admissão", f"Salário inicial R$ {salario:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")))

    # responsáveis: Operações de Loja tem um gerente por filial; os demais um para todas
    cur.execute("UPDATE departamentos SET responsavel_modo='por_filial' WHERE sigla='OPL'")
    for filial, gid in gerentes.items():
        cur.execute("INSERT INTO departamento_responsaveis VALUES (?,?,?)", (dep_id["OPL"], filial, gid))
    rh = cur.execute("SELECT f.id FROM funcionarios f JOIN cargos c ON c.id=f.cargo_id WHERE c.codigo='RH-01'").fetchone()
    fin = cur.execute("SELECT f.id FROM funcionarios f JOIN cargos c ON c.id=f.cargo_id WHERE c.codigo='FIN-01'").fetchone()
    if rh:
        cur.execute("UPDATE departamentos SET responsavel_id=? WHERE sigla='RH'", rh)
    if fin:
        cur.execute("UPDATE departamentos SET responsavel_id=? WHERE sigla='FIN'", fin)

    ids = [r[0] for r in cur.execute("SELECT id FROM funcionarios WHERE cargo_id NOT IN (SELECT id FROM cargos WHERE codigo='ADM-02')")]
    rnd.shuffle(ids)
    # 2 afastados, 2 desligados
    for fid in ids[:2]:
        ini = hoje - timedelta(days=rnd.randint(5, 40))
        cur.execute("UPDATE funcionarios SET status='afastado', afast_motivo=?, afast_inicio=?, afast_retorno=? WHERE id=?",
                    ("Auxílio-doença (INSS)", ini.isoformat(), (ini + timedelta(days=60)).isoformat(), fid))
        cur.execute("INSERT INTO historico (funcionario_id, data, tipo, titulo, descricao) VALUES (?,?,?,?,?)",
                    (fid, ini.isoformat(), "afastamento", "Afastamento", "Auxílio-doença (INSS)"))
    for fid in ids[2:4]:
        dt = hoje - timedelta(days=rnd.randint(10, 120))
        cur.execute("""UPDATE funcionarios SET status='desligado', deslig_data=?, deslig_tipo=?, deslig_aviso=?, deslig_motivo=?,
                       deslig_recontratar=? WHERE id=?""",
                    (dt.isoformat(), "Pedido de demissão", "Trabalhado", "Proposta de outra empresa", "Sim", fid))
        cur.execute("INSERT INTO historico (funcionario_id, data, tipo, titulo, descricao) VALUES (?,?,?,?,?)",
                    (fid, dt.isoformat(), "desligamento", "Desligamento", "Pedido de demissão · aviso Trabalhado"))
    # alguns registros
    for fid in ids[4:7]:
        cur.execute("INSERT INTO advertencias (funcionario_id, data, tipo, motivo, descricao, aplicada_por) VALUES (?,?,?,?,?,?)",
                    (fid, (hoje - timedelta(days=rnd.randint(5, 200))).isoformat(), "Advertência escrita",
                     "Atrasos recorrentes", "Três atrasos superiores a 15 minutos no mês.", "Gerência"))
    gerar_atestados(cur, rnd, hoje, de=760, quantidade=300)
    for fid in ids[:12]:
        ent = hoje - timedelta(days=rnd.randint(30, 200))
        cur.execute("INSERT INTO epis (funcionario_id, item, ca, quantidade, data_entrega, data_troca) VALUES (?,?,?,?,?,?)",
                    (fid, rnd.choice(["Bota de segurança", "Luva térmica", "Avental de PVC", "Protetor auricular"]),
                     str(rnd.randint(10000, 49999)), 1, ent.isoformat(), (ent + timedelta(days=180)).isoformat()))
    for fid in ids[3:9]:
        cur.execute("INSERT INTO desenvolvimento (funcionario_id, tipo, titulo, instituicao, data, carga_horaria, resultado) VALUES (?,?,?,?,?,?,?)",
                    (fid, "Treinamento", "Atendimento ao cliente", "Interno", (hoje - timedelta(days=rnd.randint(10, 300))).isoformat(), 8, "Concluído"))
    con.commit()
    con.close()
