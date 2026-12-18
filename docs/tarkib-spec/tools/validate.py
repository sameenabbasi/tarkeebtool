"""Validate the registry and the example analyses.

Checks
  Registry: unique IDs; every cross-reference resolves; content models parse and use known roles;
            heads are slots of their construction; qualifiers/relations/predicates referenced exist.
  Examples: integrity invariants I1-I7 from schema/model.ts, per View (every combination of choices),
            plus advisory checks (content-model fit) and discontinuity detection.
Run:  python3 -I tools/validate.py [--outline]
Exit code 1 on any integrity or registry error. Advisories never fail the run.
"""
import itertools
import json
import os
import re
import sys
import unicodedata

import yaml

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
REG = os.path.join(ROOT, 'registry')
EX = os.path.join(ROOT, 'examples')

errors, warnings, advisories = [], [], []


def load(name):
    with open(os.path.join(REG, name), encoding='utf-8') as f:
        return yaml.safe_load(f)


# ------------------------------------------------------------------ registry load
meta = load('meta.yaml')
cats = load('categories.yaml')
facets = load('facets.yaml')['facets']
quals = load('qualifiers.yaml')['qualifiers']
wc = load('word_classes.yaml')
roles_doc = load('roles.yaml')
roles = roles_doc['roles']
families = roles_doc['families']
cxs_doc = load('constructions.yaml')
cxs = cxs_doc['constructions']
presets = cxs_doc['presets']
attrs_doc = load('attributes.yaml')
attrs = attrs_doc['attributes']
attr_groups = attrs_doc.get('groups', [])
decls_doc = load('declensions.yaml')
decls = decls_doc['declensions']
estimates = decls_doc.get('estimates', [])
patterns_doc = load('patterns.yaml')
abwab = patterns_doc['abwab']
paradigms = patterns_doc.get('paradigms', [])
rels_doc = load('relations.yaml')
rels = rels_doc['relations']
abstract = rels_doc['abstract_governors']
preds = load('predicates.yaml')['predicates']
projs = load('projections.yaml')['projections'] if os.path.exists(os.path.join(REG, 'projections.yaml')) else []

ids = {}


def register(kind, items, key='id'):
    for it in items:
        i = it[key]
        if i in ids:
            errors.append(f'registry: duplicate id {i} ({kind} and {ids[i]})')
        ids[i] = kind


register('school', meta['schools'])
register('authority', meta['authorities'])
register('source', meta['sources'])
register('category', cats['categories'])
register('facet', facets)
register('qualifier', quals)
register('class', wc['classes'])
register('lexgroup', wc['lexgroups'])
register('family', families)
register('role', roles)
register('construction', cxs)
register('preset', presets)
register('attribute', attrs)
register('relation', rels)
register('abstract', abstract)
register('predicate', preds)
register('projection', projs)
register('declension', decls)
register('bab', abwab)

role_by = {r['id']: r for r in roles}
cx_by = {c['id']: c for c in cxs}
class_by = {c['id']: c for c in wc['classes']}
facet_by = {f['id']: f for f in facets}
qual_by = {q['id']: q for q in quals}


def need(ref, where, kinds=None):
    if ref in (None, 'any', 'any_clause', 'by_children'):
        return
    if ref not in ids:
        errors.append(f'registry: {where} references unknown id {ref}')
    elif kinds and ids[ref] not in kinds:
        errors.append(f'registry: {where} references {ref} of kind {ids[ref]}, expected {kinds}')


# ------------------------------------------------------------------ content model parser
TOKEN = re.compile(r'\s*(\{\s*\d+\s*(?:,\s*\d*\s*)?\}|[(),|&?*+]|[a-z_][a-z0-9_]*)')


def tokenize(s):
    pos, out = 0, []
    s = s.strip()
    while pos < len(s):
        m = TOKEN.match(s, pos)
        if not m:
            raise ValueError(f'bad token at {pos}: {s[pos:pos + 15]!r}')
        out.append(m.group(1))
        pos = m.end()
    return out


class P:
    def __init__(self, toks):
        self.t, self.i = toks, 0

    def peek(self):
        return self.t[self.i] if self.i < len(self.t) else None

    def eat(self, x=None):
        tok = self.peek()
        if x is not None and tok != x:
            raise ValueError(f'expected {x}, got {tok}')
        self.i += 1
        return tok

    def alt(self):
        node = [self.seq()]
        while self.peek() == '|':
            self.eat('|')
            node.append(self.seq())
        return node[0] if len(node) == 1 else ('alt', node)

    def seq(self):
        node = [self.inter()]
        while self.peek() == ',':
            self.eat(',')
            node.append(self.inter())
        return node[0] if len(node) == 1 else ('seq', node)

    def inter(self):
        node = [self.unary()]
        while self.peek() == '&':
            self.eat('&')
            node.append(self.unary())
        return node[0] if len(node) == 1 else ('inter', node)

    def unary(self):
        a = self.atom()
        tok = self.peek()
        if tok in ('?', '*', '+'):
            self.eat()
            lo, hi = {'?': (0, 1), '*': (0, None), '+': (1, None)}[tok]
            return ('rep', a, lo, hi)
        if tok and tok.startswith('{'):
            self.eat()
            nums = tok.strip('{}').split(',')
            lo = int(nums[0])
            hi = int(nums[1]) if len(nums) > 1 and nums[1].strip() else (None if len(nums) > 1 else lo)
            return ('rep', a, lo, hi)
        return a

    def atom(self):
        tok = self.peek()
        if tok == '(':
            self.eat('(')
            n = self.alt()
            self.eat(')')
            return n
        if tok and re.match(r'[a-z_]', tok):
            self.eat()
            return ('role', tok)
        raise ValueError(f'unexpected {tok}')


def parse_cm(s):
    p = P(tokenize(s))
    n = p.alt()
    if p.peek() is not None:
        raise ValueError(f'trailing tokens from {p.peek()}')
    return n


def cm_roles(n, acc=None):
    acc = set() if acc is None else acc
    if n[0] == 'role':
        acc.add(n[1])
    elif n[0] == 'rep':
        cm_roles(n[1], acc)
    else:
        for c in n[1]:
            cm_roles(c, acc)
    return acc


def cm_required(n):
    if n[0] == 'role':
        return {n[1]}
    if n[0] == 'rep':
        return cm_required(n[1]) if n[2] >= 1 else set()
    if n[0] in ('seq', 'inter'):
        out = set()
        for c in n[1]:
            out |= cm_required(c)
        return out
    # Alternation: only slots common to every branch are required.
    sets = [cm_required(c) for c in n[1]]
    return set.intersection(*sets) if sets else set()


INF = float('inf')


def cm_max(n):
    if n[0] == 'role':
        return {n[1]: 1}
    if n[0] == 'rep':
        inner = cm_max(n[1])
        mult = INF if n[3] is None else n[3]
        return {k: v * mult for k, v in inner.items()}
    out = {}
    if n[0] in ('seq', 'inter'):
        for c in n[1]:
            for k, v in cm_max(c).items():
                out[k] = out.get(k, 0) + v
        return out
    # Alternation: take the largest count from any one branch.
    for c in n[1]:
        for k, v in cm_max(c).items():
            out[k] = max(out.get(k, 0), v)
    return out


# ------------------------------------------------------------------ registry cross-checks
for f in families:
    pass
for r in roles:
    w = r['id']
    need(r.get('family'), w, {'family'})
    for p in r.get('parents', []):
        need(p, f'{w}.parents', {'construction'})
    for a in r.get('accepts', []):
        need(a.get('cat'), f'{w}.accepts', {'category'})
        need(a.get('cx'), f'{w}.accepts', {'construction'})
        cl = a.get('class')
        for c in (cl if isinstance(cl, list) else [cl] if cl else []):
            need(c, f'{w}.accepts', {'class'})
        for s in a.get('schools', []):
            need(s, f'{w}.accepts.schools', {'school', 'authority'})
    if r.get('expects_relation'):
        need(r['expects_relation'], w, {'relation'})
    # clause_function: a facet value, 'follows', or {by_position: {position: value}}
    cf = r.get('clause_function')
    cf_values = list(cf['by_position'].values()) if isinstance(cf, dict) else [cf] if cf and cf != 'follows' else []
    known_cf = {v['id'] for v in facet_by['facet/clause_function']['values']}
    for v in cf_values:
        if v not in known_cf:
            errors.append(f'registry: {w} clause_function {v} is not a value of facet/clause_function')
    for s in r.get('sources', []):
        need(s, f'{w}.sources', {'source'})
    for alt in r.get('alt', []) or []:
        if alt.get('school'):
            need(alt['school'], f'{w}.alt', {'school'})

for c in cxs:
    w = c['id']
    need(c.get('category'), w, {'category'})
    try:
        ast = parse_cm(c['content'])
    except Exception as e:  # noqa: BLE001
        errors.append(f'registry: {w} content model does not parse: {e}')
        continue
    c['_ast'] = ast
    used = cm_roles(ast)
    for slug in used:
        need(f'role/{slug}', f'{w}.content', {'role'})
    if c.get('head') and c['head'].split('/', 1)[1] not in used:
        errors.append(f'registry: {w} head {c["head"]} is not a slot of its content model')
    for k in (c.get('facets') or {}):
        need(k, f'{w}.facets', {'facet'})
    for s in c.get('sources', []):
        need(s, f'{w}.sources', {'source'})

# every role offered by a construction should list that construction as a parent (or any/any_clause)
for c in cxs:
    if '_ast' not in c:
        continue
    for slug in cm_roles(c['_ast']):
        r = role_by.get(f'role/{slug}')
        if r and not ({c['id'], 'any', 'any_clause'} & set(r.get('parents', []))):
            warnings.append(f'registry: {c["id"]} offers role/{slug} but the role does not list it as a parent')

for q in quals:
    for a in q.get('applies_to', []):
        if a != 'any':
            need(a, f'{q["id"]}.applies_to', {'role'})

for cl in wc['classes']:
    need(cl.get('parent'), cl['id'], {'class'})
    need(cl.get('lexgroup'), cl['id'], {'lexgroup'})

# predicates / relations / attributes mentioned anywhere in roles
blob = yaml.safe_dump(roles_doc, allow_unicode=True)
for ref in set(re.findall(r'\b(pred/[a-z0-9_]+|rel/[a-z0-9_]+|attr/[a-z0-9_]+|facet/[a-z0-9_]+|qual/[a-z0-9_]+|lex/[a-z0-9_]+)\b', blob)):
    need(ref, 'roles.yaml (text)', None)
blob = yaml.safe_dump(cxs_doc, allow_unicode=True)
for ref in set(re.findall(r'\b(role/[a-z0-9_]+|cx/[a-z0-9_]+|rel/[a-z0-9_]+|attr/[a-z0-9_]+|facet/[a-z0-9_]+|qual/[a-z0-9_]+|class/[a-z0-9_]+)\b', blob)):
    need(ref, 'constructions.yaml (text)', None)
# schools, authorities and sources mentioned anywhere in the registry
for name, doc in (('roles.yaml', roles_doc), ('constructions.yaml', cxs_doc), ('facets.yaml', facets), ('qualifiers.yaml', quals), ('attributes.yaml', attrs), ('projections.yaml', projs), ('word_classes.yaml', wc), ('declensions.yaml', decls_doc), ('patterns.yaml', patterns_doc)):
    blob = yaml.safe_dump(doc, allow_unicode=True)
    for ref in set(re.findall(r'\b(school/[a-z0-9_]+|auth/[a-z0-9_]+|src/[a-z0-9_]+|proj/[a-z0-9_]+)\b', blob)):
        need(ref, f'{name} (text)', None)

# ------------------------------------------------------------------ the ṣarf layer (registry 0.3)
attr_by = {a['id']: a for a in attrs}
group_ids = {g['id'] for g in attr_groups}


def value_ids(values):
    out = set()
    for v in values or []:
        out.add(v['id'])
        out |= value_ids(v.get('children'))
    return out


def attr_values(aid):
    return value_ids(attr_by.get(aid, {}).get('values'))


def check_values(owner, values):
    for v in values or []:
        for c in v.get('applies_to', []) or []:
            need(c, f'{owner}:{v["id"]}.applies_to', {'class'})
        for s in v.get('sources', []) or []:
            need(s, f'{owner}:{v["id"]}.sources', {'source'})
        for alt in v.get('alt', []) or []:
            if alt.get('school'):
                need(alt['school'], f'{owner}:{v["id"]}.alt', {'school'})
        check_values(owner, v.get('children'))


for a in attrs:
    w = a['id']
    if a.get('group') is not None and a['group'] not in group_ids:
        errors.append(f'registry: {w} group {a["group"]} is not in attributes.yaml groups')
    for c in a.get('applies_to', []) or []:
        need(c, f'{w}.applies_to', {'class'})
    for c in (a.get('pass') or {}).get('for', []) or []:
        need(c, f'{w}.pass.for', {'class'})
    if a.get('values_from') not in (None, 'bab', 'lexgroup'):
        errors.append(f'registry: {w} values_from {a["values_from"]} is not bab or lexgroup')
    rb = a.get('replacedBy')
    for r in (rb if isinstance(rb, list) else [rb] if rb else []):
        need(r, f'{w}.replacedBy', {'attribute', 'class'})
    for d in a.get('derived_from', []) or []:
        need(d, f'{w}.derived_from', {'attribute'})
    blob = yaml.safe_dump(a.get('when'), allow_unicode=True) if a.get('when') else ''
    for ref in set(re.findall(r'\b(pred/[a-z0-9_]+|attr/[a-z0-9_]+|class/[a-z0-9_]+|lex/[a-z0-9_]+)\b', blob)):
        need(ref, f'{w}.when', None)
    check_values(w, a.get('values'))
    for cell in a.get('cells', []) or []:
        for k, attr in (('person', 'attr/person'), ('gender', 'attr/gender'), ('number', 'attr/number')):
            if cell.get(k) is not None and cell[k] not in attr_values(attr):
                errors.append(f'registry: {w} cell {cell["n"]} {k} {cell[k]} is not a value of {attr}')

for v in attr_by['attr/number']['values']:
    if v.get('sigha') not in ('mufrad', 'muthanna', 'plural'):
        errors.append(f'registry: attr/number:{v["id"]} needs a sigha of mufrad, muthanna or plural')

derivations = attr_values('attr/derivation')
for cl in wc['classes']:
    if cl.get('derivation') is not None and cl['derivation'] not in derivations:
        errors.append(f'registry: {cl["id"]} derivation {cl["derivation"]} is not a value of attr/derivation')

signs = attr_values('attr/irab_sign')
states = attr_values('attr/inflection_state')
for k, v in (decls_doc.get('original') or {}).items():
    if k not in states or v not in signs:
        errors.append(f'registry: declensions original {k}: {v} is not a state and a sign')
for d in decls:
    w = d['id']
    if d.get('like'):
        need(d['like'], f'{w}.like', {'declension'})
    elif not d.get('signs'):
        errors.append(f'registry: {w} has neither signs nor like')
    for k, v in (d.get('signs') or {}).items():
        if k not in states or v not in signs:
            errors.append(f'registry: {w} sign {k}: {v} is not a state and a sign')
    for k, vs in (d.get('also') or {}).items():
        for v in vs:
            if k not in states or v not in signs:
                errors.append(f'registry: {w} also {k}: {v} is not a state and a sign')
    blob = yaml.safe_dump(d.get('when'), allow_unicode=True) if d.get('when') else ''
    for ref in set(re.findall(r'\b(pred/[a-z0-9_]+|attr/[a-z0-9_]+|class/[a-z0-9_]+|lex/[a-z0-9_]+)\b', blob)):
        need(ref, f'{w}.when', None)
    for s in d.get('sources', []) or []:
        need(s, f'{w}.sources', {'source'})
for e in estimates:
    if e.get('ending') and e['ending'] not in attr_values('attr/ending'):
        errors.append(f'registry: estimate ending {e["ending"]} is not a value of attr/ending')
    if e.get('reason') and e['reason'] not in attr_values('attr/taqdir_reason'):
        errors.append(f'registry: estimate reason {e["reason"]} is not a value of attr/taqdir_reason')
    for p in e.get('places', []):
        if p not in attr_values('attr/sign_place'):
            errors.append(f'registry: estimate place {p} is not a value of attr/sign_place')
    for st in e.get('muqaddar', []):
        if st not in states:
            errors.append(f'registry: estimate state {st} is not a state')
for b in abwab:
    for alt in b.get('alt', []) or []:
        if alt.get('school'):
            need(alt['school'], f'{b["id"]}.alt', {'school'})
for p in paradigms:
    for b in p.get('verify_for', []) or []:
        need(b, f'{p["id"]}.verify_for', {'bab'})

# ------------------------------------------------------------------ examples
MARKS = {'Mn', 'Me'}


def check_example(path, outline):
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    name = os.path.basename(path)
    text = d['source']['text']
    segs, nodes, relsx = d['segments'], d['nodes'], d['relations']
    seg_order = sorted(segs, key=lambda s: (segs[s]['span']['start'], segs[s]['span']['end']))
    seg_pos = {s: i for i, s in enumerate(seg_order)}

    # I4 segments
    for sid, s in segs.items():
        a, b = s['span']['start'], s['span']['end']
        if not (0 <= a < b <= len(text)):
            errors.append(f'{name}: I4 span out of range {sid}')
            continue
        if text[a:b] != s['quote']['exact']:
            errors.append(f'{name}: I4 quote mismatch {sid}')
        if unicodedata.category(text[a]) in MARKS:
            errors.append(f'{name}: I4 span {sid} starts on a combining mark')
        if b < len(text) and unicodedata.category(text[b]) in MARKS:
            errors.append(f'{name}: I4 span {sid} ends before a combining mark')
    spans = sorted((s['span']['start'], s['span']['end'], k) for k, s in segs.items())
    for (a1, b1, k1), (a2, b2, k2) in zip(spans, spans[1:]):
        if a2 < b1 and not (segs[k1].get('restored') or segs[k2].get('restored')):
            errors.append(f'{name}: I4 overlapping segments {k1} {k2}')

    # I1 references
    can_expand = True
    edge_ids = set()
    for nid, n in nodes.items():
        if n['id'] != nid:
            errors.append(f'{name}: I1 key/id mismatch {nid}')
        if n['kind'] == 'leaf':
            if n['segmentId'] not in segs:
                errors.append(f'{name}: I1 leaf {nid} -> missing segment')
                can_expand = False
            need(n.get('wordClass'), f'{name}:{nid}', {'class'})
        elif n['kind'] == 'implicit':
            need(n.get('wordClass'), f'{name}:{nid}', {'class'})
            if n.get('anchor') and n['anchor']['segmentId'] not in segs:
                errors.append(f'{name}: I1 implicit anchor missing {nid}')
        elif n['kind'] == 'composition':
            need(n.get('construction'), f'{name}:{nid}', {'construction'})
            for e in n['children']:
                if e['id'] in edge_ids:
                    errors.append(f'{name}: I1 duplicate edge {e["id"]}')
                edge_ids.add(e['id'])
                if e['childId'] is not None and e['childId'] not in nodes:
                    errors.append(f'{name}: I1 edge {e["id"]} -> missing child')
                    can_expand = False
                need(e.get('role'), f'{name}:{e["id"]}', {'role'})
                for q in e.get('qualifiers', []):
                    need(q, f'{name}:{e["id"]}', {'qualifier'})
            for fk, fv in (n.get('facets') or {}).items():
                need(fk, f'{name}:{nid}', {'facet'})
        elif n['kind'] == 'choice':
            if not n['alternatives']:
                errors.append(f'{name}: I6 empty choice {nid}')
                can_expand = False
            for a in n['alternatives']:
                if a['nodeId'] not in nodes:
                    errors.append(f'{name}: I1 alternative -> missing node')
                    can_expand = False
                need(a.get('role'), f'{name}:{a["id"]}', {'role'})
                for r_id in a.get('relationIds', []):
                    if r_id not in relsx:
                        errors.append(f'{name}: I1 alternative relation missing {r_id}')
    for rid, r in relsx.items():
        need(r['type'], f'{name}:{rid}', {'relation'})
        for end in (r['from'], r['to']):
            if 'node' in end and end['node'] not in nodes:
                errors.append(f'{name}: I7 relation {rid} endpoint missing')
            if 'abstract' in end:
                need(end['abstract'], f'{name}:{rid}', {'abstract'})
    for rd in (d.get('readings') or {}).values():
        for c, a in rd['select'].items():
            if c not in nodes or a not in {x['id'] for x in nodes[c]['alternatives']}:
                errors.append(f'{name}: I6 reading {rd["id"]} selects a missing alternative')

    # I2 acyclicity over the full structural graph
    def kids_all(nid):
        n = nodes[nid]
        if n['kind'] == 'composition':
            return [e['childId'] for e in n['children'] if e['childId']]
        if n['kind'] == 'choice':
            return [a['nodeId'] for a in n['alternatives']]
        return []

    state = {}

    def dfs(u):
        nonlocal can_expand
        state[u] = 1
        for v in kids_all(u):
            if state.get(v) == 1:
                errors.append(f'{name}: I2 cycle through {u} -> {v}')
                can_expand = False
            elif v in nodes and v not in state:
                dfs(v)
        state[u] = 2

    for r in d['roots']:
        if r not in nodes:
            errors.append(f'{name}: I1 missing root {r}')
            can_expand = False
        else:
            dfs(r)

    # Walking or outlining a broken graph would mask the errors above with a traceback.
    if not can_expand:
        return d

    # Views: every combination of choice selections
    choices = [k for k, n in nodes.items() if n['kind'] == 'choice']
    combos = list(itertools.product(*[range(len(nodes[c]['alternatives'])) for c in choices])) or [()]
    disc_report = set()
    for combo in combos:
        sel = dict(zip(choices, combo))
        parent, role_of = {}, {}
        active_rel = {rid for rid in relsx}
        for c, i in sel.items():
            for j, a in enumerate(nodes[c]['alternatives']):
                if j != i:
                    active_rel -= set(a.get('relationIds', []))

        def resolve(nid):
            while nodes[nid]['kind'] == 'choice':
                nid = nodes[nid]['alternatives'][sel[nid]]['nodeId']
            return nid

        def walk(nid, par):
            nid = resolve(nid)
            if par is not None:
                if nid in parent and parent[nid] != par:
                    errors.append(f'{name}: I3 node {nid} has two parents in view {sel}')
                parent[nid] = par
            n = nodes[nid]
            if n['kind'] == 'composition':
                for e in n['children']:
                    if e['childId']:
                        ch = e['childId']
                        role = e['role']
                        if nodes[ch]['kind'] == 'choice':
                            alt = nodes[ch]['alternatives'][sel[ch]]
                            role = alt.get('role', role)
                        role_of[resolve(ch)] = role
                        walk(ch, nid)

        for r in d['roots']:
            walk(r, None)

        def leaves_of(nid):
            n = nodes[nid]
            if n['kind'] == 'leaf':
                return [seg_pos[n['segmentId']]]
            if n['kind'] == 'composition':
                out = []
                for e in n['children']:
                    if e['childId']:
                        out += leaves_of(resolve(e['childId']))
                return out
            return []

        # advisories: content-model fit
        for nid in set(parent) | {resolve(r) for r in d['roots']}:
            n = nodes[nid]
            if n['kind'] != 'composition' or not n.get('construction'):
                continue
            cx = cx_by.get(n['construction'])
            if not cx or '_ast' not in cx:
                continue
            counts = {}
            for e in n['children']:
                if e['childId']:
                    ch = e['childId']
                    role = e['role']
                    if nodes[ch]['kind'] == 'choice':
                        role = nodes[ch]['alternatives'][sel[ch]].get('role', role)
                    if role:
                        slug = role.split('/', 1)[1]
                        counts[slug] = counts.get(slug, 0) + 1
            allowed = cm_roles(cx['_ast'])
            for slug in counts:
                if slug not in allowed:
                    r = role_by.get(f'role/{slug}', {})
                    if 'any' in r.get('parents', []) or ('any_clause' in r.get('parents', []) and cx['kind'] == 'clause'):
                        continue
                    advisories.append(f'{name}: {nid} ({cx["id"]}) has role/{slug}, not in its content model')
            for slug in cm_required(cx['_ast']):
                if counts.get(slug, 0) == 0:
                    advisories.append(f'{name}: {nid} ({cx["id"]}) lacks required role/{slug}')
            mx = cm_max(cx['_ast'])
            for slug, k in counts.items():
                if slug in mx and k > mx[slug]:
                    advisories.append(f'{name}: {nid} ({cx["id"]}) has {k}x role/{slug}, max {mx[slug]}')
            # discontinuity (info)
            pos = sorted(set(leaves_of(nid)))
            if pos and pos[-1] - pos[0] + 1 != len(pos):
                disc_report.add(f'{nid} ({cx["id"]})')

        if outline:
            print(f'\n== {name}  view {sel or "(no choices)"}')

            def show(nid, depth, role):
                n = nodes[nid]
                lab = role_by.get(role, {}).get('ar', role or '·') if role else ''
                if n['kind'] == 'leaf':
                    s = segs[n['segmentId']]['quote']['exact']
                    print('  ' * depth + f'[{lab}] {s}')
                elif n['kind'] == 'implicit':
                    print('  ' * depth + f'[{lab}] ({n.get("text", "∅")}) {n["implicitKind"]}')
                else:
                    cx = cx_by.get(n['construction'], {})
                    print('  ' * depth + f'[{lab}] {cx.get("ar", n["construction"])}')
                    for e in n['children']:
                        if e['childId']:
                            show(resolve(e['childId']), depth + 1, role_of.get(resolve(e['childId']), e['role']))

            for r in d['roots']:
                show(resolve(r), 0, None)
    for x in sorted(disc_report):
        warnings.append(f'{name}: discontinuous composition {x} (allowed; renderer must route it)')
    return d


def main():
    outline = '--outline' in sys.argv
    n = 0
    for fn in sorted(os.listdir(EX)):
        if fn.endswith('.json'):
            check_example(os.path.join(EX, fn), outline)
            n += 1
    print(f'\nregistry: {len(roles)} roles, {len(cxs)} constructions, {len(presets)} presets, '
          f'{len(wc["classes"])} classes, {len(rels)} relations, {len(attrs)} attributes, '
          f'{len(facets)} facets, {len(quals)} qualifiers, {len(preds)} predicates')
    print(f'examples checked: {n}')
    for label, items in (('ERROR', errors), ('WARN', warnings), ('ADVISORY', advisories)):
        for it in sorted(set(items)):
            print(f'{label}: {it}')
    print(f'\n{len(set(errors))} errors, {len(set(warnings))} warnings, {len(set(advisories))} advisories')
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
