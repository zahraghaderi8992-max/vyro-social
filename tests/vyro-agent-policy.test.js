import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canRunEditSorceJob,
  hasSingleClaimedJob,
  createEditSorceFailurePatch
} from '../cloudflare/vyro-agent-policy.js';

const approvedJob = {
  target_agent: 'edit_sorc',
  status: 'approved',
  approved_by: 'owner-1'
};

test('Edit Sorce accepts only an owner-approved job assigned to Edit Sorce', () => {
  assert.equal(canRunEditSorceJob(approvedJob, 'owner-1'), true);
  assert.equal(canRunEditSorceJob(approvedJob, 'other-user'), false);
  assert.equal(canRunEditSorceJob({ ...approvedJob, target_agent: 'live_kod' }, 'owner-1'), false);
  assert.equal(canRunEditSorceJob({ ...approvedJob, status: 'awaiting_owner_approval' }, 'owner-1'), false);
  assert.equal(canRunEditSorceJob({ ...approvedJob, approved_by: null }, 'owner-1'), false);
});

test('Edit Sorce rejects missing job and missing identity', () => {
  assert.equal(canRunEditSorceJob(null, 'owner-1'), false);
  assert.equal(canRunEditSorceJob(approvedJob, ''), false);
  assert.equal(canRunEditSorceJob(approvedJob, null), false);
});

test('atomic claim succeeds only when exactly one row was returned', () => {
  assert.equal(hasSingleClaimedJob([{ id: 'job-1', status: 'running' }]), true);
  assert.equal(hasSingleClaimedJob([]), false);
  assert.equal(hasSingleClaimedJob([{ id: 'a' }, { id: 'b' }]), false);
  assert.equal(hasSingleClaimedJob(null), false);
});

test('failure transition only changes a running job', () => {
  const patch = createEditSorceFailurePatch('running', 'EDIT_SORCE_FAILED', 'network issue', '2026-12-28T00:00:00.000Z');
  assert.deepEqual(patch, {
    status: 'failed',
    result: { error_code: 'EDIT_SORCE_FAILED', detail: 'network issue' },
    updated_at: '2026-12-28T00:00:00.000Z'
  });
  assert.equal(createEditSorceFailurePatch('approved', 'X', 'no'), null);
  assert.equal(createEditSorceFailurePatch('pr_created', 'X', 'no'), null);
  assert.equal(createEditSorceFailurePatch('failed', 'X', 'no'), null);
});

test('failure transition bounds diagnostic data', () => {
  const patch = createEditSorceFailurePatch('running', 'X'.repeat(150), 'D'.repeat(900));
  assert.equal(patch.result.error_code.length, 100);
  assert.equal(patch.result.detail.length, 500);
});

test('failure transition supplies stable fallback code and safe empty detail', () => {
  const patch = createEditSorceFailurePatch('running', '', null, 'fixed-time');
  assert.equal(patch.result.error_code, 'EDIT_SORC_EXECUTION_FAILED');
  assert.equal(patch.result.detail, '');
  assert.equal(patch.updated_at, 'fixed-time');
});
