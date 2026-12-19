"""Reference builder and validator for docs/tarkib-spec."""
import importlib.util
import io
import json
import math
import runpy
import shutil
import sys
import tempfile
import unittest
from contextlib import contextmanager, redirect_stdout
from pathlib import Path
from unittest.mock import patch

import yaml


SPEC = Path(__file__).resolve().parents[2] / 'docs' / 'tarkib-spec'


def load_tool(name):
    spec = importlib.util.spec_from_file_location(name, SPEC / 'tools' / f'{name}.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


build = load_tool('build_examples')
validate = load_tool('validate')


class ToolCommands(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        # Both scripts locate registry/ and examples/ relative to their own path.
        # Link only the scripts, never the output directory or its contents.
        (self.root / 'tools').mkdir()
        for name in ('build_examples.py', 'validate.py'):
            (self.root / 'tools' / name).symlink_to(SPEC / 'tools' / name)
        shutil.copytree(SPEC / 'registry', self.root / 'registry')

    def run_tool(self, name, *args, expected_exit):
        script = str(self.root / 'tools' / name)
        output = io.StringIO()
        with patch.object(sys, 'argv', [script, *args]), redirect_stdout(output):
            with self.assertRaises(SystemExit) as exit_status:
                runpy.run_path(script, run_name='__main__')
        self.assertEqual(exit_status.exception.code, expected_exit, output.getvalue())
        return output.getvalue()

    def test_regeneration_reproduces_the_worked_analyses_and_outlines_every_view(self):
        self.run_tool('build_examples.py', expected_exit=None)
        examples = self.root / 'examples'
        expected = sorted((SPEC / 'examples').glob('*.json'))
        self.assertEqual(sorted(p.name for p in examples.iterdir()), [p.name for p in expected])
        for reference in expected:
            with self.subTest(example=reference.name):
                doc = json.loads((examples / reference.name).read_text(encoding='utf-8'))
                self.assertEqual(doc, json.loads(reference.read_text(encoding='utf-8')))
                for segment in doc['segments'].values():
                    span = segment['span']
                    text = doc['source']['text']
                    self.assertEqual(text[span['start']:span['end']], segment['quote']['exact'])
                    self.assertEqual(text[:span['start']].count(' '), segment['wordIndex'])

        (examples / 'notes.txt').write_text('Not an analysis', encoding='utf-8')
        report = self.run_tool('validate.py', '--outline', expected_exit=0)
        self.assertIn('examples checked: 8', report)
        self.assertEqual(report.count('== ex'), 14)
        self.assertEqual(report.count('== ex02.json  view'), 2)
        self.assertIn('[مبتدأ] زَيْدٌ', report)
        self.assertIn('[فاعل] (هو) mustatir', report)
        self.assertIn('[فاعل] زَيْدٌ', report)
        self.assertIn('WARN: ex03.json: discontinuous composition', report)
        self.assertIn('WARN: ex04.json: discontinuous composition', report)
        self.assertIn('0 errors, 2 warnings, 0 advisories', report)

    def test_missing_required_slots_only_advise_and_do_not_fail_the_command(self):
        examples = self.root / 'examples'
        examples.mkdir()
        b = build.Builder('doc', 'زيد', ['زيد'], 'unfinished clause')
        root = b.comp('cx/jumla_ismiyya', [('role/mubtada', b.leaf(1)), ('role/khabar', None)])
        (examples / 'draft.json').write_text(json.dumps(b.doc([root])), encoding='utf-8')
        report = self.run_tool('validate.py', expected_exit=0)
        self.assertIn(f'ADVISORY: draft.json: {root} (cx/jumla_ismiyya) lacks required role/khabar', report)
        self.assertIn('0 errors, 0 warnings, 1 advisories', report)
        self.assertNotIn('== draft.json', report)

    @contextmanager
    def edit_registry(self, name):
        path = self.root / 'registry' / f'{name}.yaml'
        doc = yaml.safe_load(path.read_text(encoding='utf-8'))
        yield doc
        path.write_text(yaml.safe_dump(doc, allow_unicode=True), encoding='utf-8')

    def test_registry_collects_bad_cross_references_and_content_models(self):
        (self.root / 'examples').mkdir()
        with self.edit_registry('roles') as doc:
            doc['roles'].extend([
                {'id': 'role/test', 'family': 'class/ism', 'clause_function': 'unlisted'},
                {'id': 'role/test'},
            ])
        with self.edit_registry('constructions') as doc:
            doc['constructions'].extend([
                {'id': 'cx/bad', 'kind': 'phrase', 'content': 'mudaf,'},
                {'id': 'cx/test', 'kind': 'clause', 'content': 'mudaf, missing, harf_zaid, harf_tawkid',
                 'head': 'role/mudaf_ilayh'},
            ])
        report = self.run_tool('validate.py', expected_exit=1)
        for problem in (
            'duplicate id role/test (role and role)',
            "role/test references class/ism of kind class, expected {'family'}",
            'role/test clause_function unlisted is not a value of facet/clause_function',
            'cx/bad content model does not parse: unexpected None',
            'cx/test.content references unknown id role/missing',
            'cx/test head role/mudaf_ilayh is not a slot of its content model',
        ):
            self.assertIn('ERROR: registry: ' + problem, report)
        self.assertIn('WARN: registry: cx/test offers role/mudaf ', report)
        self.assertNotIn('offers role/harf_', report)

    def test_morphology_checks_use_the_attribute_value_catalogues(self):
        (self.root / 'examples').mkdir()
        with self.edit_registry('attributes') as doc:
            number = next(a for a in doc['attributes'] if a['id'] == 'attr/number')
            number['values'].append({'id': 'new_number'})
            doc['attributes'].append({
                'id': 'attr/test', 'group': 'absent', 'values_from': 'role',
                'cells': [{'n': 15, 'person': 'unlisted'}],
            })
        with self.edit_registry('word_classes') as doc:
            doc['classes'].append({'id': 'class/test', 'derivation': 'unlisted'})
        with self.edit_registry('declensions') as doc:
            doc['original']['unknown'] = 'damma'
            doc['declensions'].extend([
                {'id': 'decl/empty'},
                {'id': 'decl/test', 'signs': {'rafa': 'unknown'}, 'also': {'unknown': ['kasra']}},
            ])
            doc['estimates'].append({
                'ending': 'unknown', 'reason': 'absent', 'places': ['invalid'], 'muqaddar': ['missing'],
            })
        report = self.run_tool('validate.py', expected_exit=1)
        for problem in (
            'attr/test group absent is not in attributes.yaml groups',
            'attr/test values_from role is not bab or lexgroup',
            'attr/test cell 15 person unlisted is not a value of attr/person',
            'attr/number:new_number needs a sigha of mufrad, muthanna or plural',
            'class/test derivation unlisted is not a value of attr/derivation',
            'declensions original unknown: damma is not a state and a sign',
            'decl/empty has neither signs nor like',
            'decl/test sign rafa: unknown is not a state and a sign',
            'decl/test also unknown: kasra is not a state and a sign',
            'estimate ending unknown is not a value of attr/ending',
            'estimate reason absent is not a value of attr/taqdir_reason',
            'estimate place invalid is not a value of attr/sign_place',
            'estimate state missing is not a state',
        ):
            self.assertIn('ERROR: registry: ' + problem, report)


class ContentModels(unittest.TestCase):
    def test_branch_intersection_and_repeated_slots(self):
        model = validate.parse_cm(' (head, tail{2} & tail?) | (head, extra{1,}, tail{1,2}) ')
        self.assertEqual(validate.cm_roles(model), {'head', 'tail', 'extra'})
        self.assertEqual(validate.cm_required(model), {'head', 'tail'})
        self.assertEqual(validate.cm_max(model), {'head': 1, 'tail': 3, 'extra': math.inf})

    def test_rejects_partial_and_malformed_expressions(self):
        for expression, error in (
            ('head#', "bad token at 4: '#'"),
            ('(head', 'expected ), got None'),
            ('head | *', 'unexpected *'),
            ('head tail', 'trailing tokens from tail'),
        ):
            with self.subTest(expression=expression):
                with self.assertRaises(ValueError) as failure:
                    validate.parse_cm(expression)
                self.assertEqual(str(failure.exception), error)


class ExampleBuilder(unittest.TestCase):
    def test_segments_must_follow_text_order(self):
        with self.assertRaisesRegex(ValueError, "sample: segment 'زيد' not found after 7"):
            build.Builder('sample', 'زيد قام', ['قام', 'زيد'], 'out of order')

    def test_untyped_leaf_and_unanchored_ellipsis_are_not_auto_completed(self):
        b = build.Builder('sample', 'زيد', ['زيد'], 'fragment', schools=['school/basri'])
        leaf = b.leaf(1)
        omitted = b.imp('mahdhuf')
        doc = b.doc([leaf, omitted])
        self.assertEqual(doc['meta']['schools'], ['school/basri'])
        self.assertNotIn('wordClass', doc['nodes'][leaf])
        self.assertNotIn('anchor', doc['nodes'][omitted])
        self.assertNotIn('text', doc['nodes'][omitted])


class ExampleValidation(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / 'sample.json'
        for name in ('errors', 'warnings', 'advisories'):
            replacement = patch.object(validate, name, [])
            replacement.start()
            self.addCleanup(replacement.stop)

    def check(self, doc, outline=False):
        self.path.write_text(json.dumps(doc), encoding='utf-8')
        output = io.StringIO()
        with redirect_stdout(output):
            self.assertEqual(validate.check_example(self.path, outline), doc)
        return output.getvalue()

    def test_segment_offsets_quotes_and_combining_marks(self):
        b = build.Builder('doc', 'قَامَ', ['ق', 'َ', 'ا', 'مَ'], 'split mark')
        b.segments['doc:s3']['quote']['exact'] = 'ب'
        b.segments['doc:s4']['span']['end'] = 10
        self.check(b.doc([]))
        self.assertCountEqual(validate.errors, [
            'sample.json: I4 span doc:s1 ends before a combining mark',
            'sample.json: I4 span doc:s2 starts on a combining mark',
            'sample.json: I4 quote mismatch doc:s3',
            'sample.json: I4 span out of range doc:s4',
        ])

    def test_overlap_is_only_allowed_for_restored_letters(self):
        b = build.Builder('doc', 'عمّ', ['ع', 'مّ'], 'fused letters')
        b.segments['doc:s1'].update(span={'start': 0, 'end': 3}, quote={'exact': 'عمّ'})
        doc = b.doc([b.leaf(1), b.leaf(2)])
        self.check(doc)
        self.assertEqual(validate.errors, ['sample.json: I4 overlapping segments doc:s1 doc:s2'])
        validate.errors.clear()
        doc['segments']['doc:s2']['restored'] = 'ما'
        self.check(doc)
        self.assertEqual(validate.errors, [])

    def test_missing_segments_invalidate_leaves_and_anchors_before_outlining(self):
        b = build.Builder('doc', 'زيد', ['زيد'], 'missing references')
        leaf = b.leaf(1)
        implicit = b.imp('mustatir', anchor=(1, 'after'))
        del b.segments['doc:s1']
        self.check(b.doc([leaf, implicit]), outline=True)
        self.assertCountEqual(validate.errors, [
            f'sample.json: I1 leaf {leaf} -> missing segment',
            f'sample.json: I1 implicit anchor missing {implicit}',
        ])

    def test_missing_children_and_roots_do_not_hide_duplicate_edges(self):
        b = build.Builder('doc', 'زيد', ['زيد'], 'broken tree')
        root = b.comp(None, [(None, b.leaf(1)), (None, 'absent')])
        first, second = b.nodes[root]['children']
        first['id'] = second['id']
        self.check(b.doc([root, 'deleted']))
        self.assertCountEqual(validate.errors, [
            f'sample.json: I1 duplicate edge {second["id"]}',
            f'sample.json: I1 edge {second["id"]} -> missing child',
            'sample.json: I1 missing root deleted',
        ])

    def test_id_consistency_is_checked_even_for_unrecognized_node_kinds(self):
        b = build.Builder('doc', 'زيد', ['زيد'], 'invalid node')
        b.nodes['original'] = {'kind': 'unknown', 'id': 'renamed'}
        self.check(b.doc([]))
        self.assertIn('sample.json: I1 key/id mismatch original', validate.errors)

    def test_empty_choice_has_no_resolvable_view(self):
        b = build.Builder('doc', 'زيد', ['زيد'], 'no alternatives')
        empty = b.choice('empty', [])
        self.check(b.doc([empty]))
        self.assertEqual(validate.errors, [f'sample.json: I6 empty choice {empty}'])

    def test_missing_alternative_targets_readings_and_relation_endpoints(self):
        b = build.Builder('doc', 'زيد', ['زيد'], 'missing references')
        choice = b.choice('reading', [{'nodeId': 'absent', 'relationIds': ['deleted']}])
        reading = b.reading('bad selection', {choice: 'other'})
        relation = b.rel('rel/amil', {'abstract': 'abstract/ibtida'}, {'node': 'absent'})
        self.check(b.doc([choice]))
        self.assertCountEqual(validate.errors, [
            'sample.json: I1 alternative -> missing node',
            'sample.json: I1 alternative relation missing deleted',
            f'sample.json: I7 relation {relation} endpoint missing',
            f'sample.json: I6 reading {reading} selects a missing alternative',
        ])

    def test_cycle_through_an_alternative_cannot_be_expanded(self):
        b = build.Builder('doc', 'زيد', ['زيد'], 'cycle')
        root = b.comp(None, [(None, None)])
        choice = b.choice('loop', [{'nodeId': b.leaf(1)}, {'nodeId': root}])
        b.nodes[root]['children'][0]['childId'] = choice
        self.check(b.doc([root]))
        self.assertEqual(validate.errors, [f'sample.json: I2 cycle through {choice} -> {root}'])

    def test_sharing_is_invalid_only_in_the_view_with_two_parents(self):
        b = build.Builder('doc', 'زيد قام', ['زيد', 'قام'], 'shared leaf')
        leaf = b.leaf(1)
        choice = b.choice('subject', [{'nodeId': b.leaf(2)}, {'nodeId': leaf}])
        left = b.comp(None, [(None, leaf)])
        right = b.comp(None, [(None, choice)])
        self.check(b.doc([left, right]))
        selection = {choice: 1}
        self.assertEqual(validate.errors, [
            f'sample.json: I3 node {leaf} has two parents in view {selection}',
        ])

    def test_unknown_construction_has_no_content_model_advice(self):
        b = build.Builder('doc', 'زيد', ['زيد'], 'unknown')
        root = b.comp('cx/absent', [('role/fail', b.leaf(1))])
        self.check(b.doc([root]))
        self.assertEqual(validate.errors, [f'registry: sample.json:{root} references unknown id cx/absent'])
        self.assertEqual(validate.advisories, [])

    def test_holes_and_role_overrides_change_advice_but_do_not_fail_validation(self):
        b = build.Builder('doc', 'زيد قام', ['زيد', 'قام'], 'role alternatives')
        verb = b.leaf(2)
        choice = b.choice('role', [{'nodeId': verb}, {'nodeId': verb, 'role': 'role/mubtada'}])
        root = b.comp('cx/jumla_ismiyya', [
            ('role/mubtada', b.leaf(1)), ('role/khabar', choice), ('role/khabar', None),
            (None, b.imp('mahdhuf')), ('role/mudaf', b.imp('mahdhuf')),
            ('role/harf_zaid', b.imp('mahdhuf')), ('role/harf_tawkid', b.imp('mahdhuf')),
        ])
        outline = self.check(b.doc([root]), outline=True)
        self.assertIn('[خبر] قام', outline)
        self.assertIn('[مبتدأ] قام', outline)
        self.assertNotIn('None', outline)
        self.assertEqual(validate.errors, [])
        prefix = f'sample.json: {root} (cx/jumla_ismiyya) '
        self.assertCountEqual(validate.advisories, [
            prefix + 'has role/mudaf, not in its content model',
            prefix + 'has role/mudaf, not in its content model',
            prefix + 'lacks required role/khabar',
            prefix + 'has 2x role/mubtada, max 1',
        ])
