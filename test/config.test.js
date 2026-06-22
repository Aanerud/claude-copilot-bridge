import { describe, it } from 'node:test';
import assert from 'node:assert';
import { pathToProjectName, projectNameToPath } from '../src/config.js';

describe('config', () => {
  describe('pathToProjectName', () => {
    it('converts Windows path to project name', () => {
      const result = pathToProjectName('C:\\Development\\MyProject');
      assert.strictEqual(result, 'C-Development-MyProject');
    });

    it('converts Unix path to project name', () => {
      const result = pathToProjectName('/home/user/projects/myapp');
      assert.strictEqual(result, '-home-user-projects-myapp');
    });

    it('handles trailing slashes', () => {
      const result = pathToProjectName('C:\\Development\\MyProject\\');
      assert.strictEqual(result, 'C-Development-MyProject');
    });

    it('handles multiple consecutive separators', () => {
      const result = pathToProjectName('C:\\\\Development\\\\MyProject');
      assert.strictEqual(result, 'C-Development-MyProject');
    });
  });

  describe('projectNameToPath', () => {
    it('converts project name back to Windows path', () => {
      const result = projectNameToPath('C-Development-MyProject');
      // On Windows this returns Windows path, on Unix it won't match exactly
      assert.ok(result.includes('Development'));
      assert.ok(result.includes('MyProject'));
    });
  });
});
