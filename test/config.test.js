import { describe, it } from 'node:test';
import assert from 'node:assert';
import { pathToProjectName, projectNameToPath } from '../src/config.js';

describe('config', () => {
  describe('pathToProjectName', () => {
    it('converts Windows path to project name with double dash', () => {
      const result = pathToProjectName('C:\\Development\\MyProject');
      assert.strictEqual(result, 'C--Development-MyProject');
    });

    it('converts underscores to dashes', () => {
      const result = pathToProjectName('C:\\Development_Local\\claudeSkills');
      assert.strictEqual(result, 'C--Development-Local-claudeSkills');
    });

    it('converts Unix path to project name', () => {
      const result = pathToProjectName('/home/user/projects/myapp');
      assert.strictEqual(result, '-home-user-projects-myapp');
    });

    it('handles trailing slashes', () => {
      const result = pathToProjectName('C:\\Development\\MyProject\\');
      assert.strictEqual(result, 'C--Development-MyProject');
    });

    it('preserves multiple dashes (does not collapse)', () => {
      const result = pathToProjectName('C:\\Development\\MyProject');
      // C: becomes C-, then \ becomes -, so C:\ = C--
      assert.ok(result.startsWith('C--'));
    });
  });

  describe('projectNameToPath', () => {
    it('converts project name back to Windows path', () => {
      const result = projectNameToPath('C--Development-MyProject');
      assert.ok(result.startsWith('C:'));
      assert.ok(result.includes('Development'));
      assert.ok(result.includes('MyProject'));
    });

    it('handles Unix-style project names', () => {
      const result = projectNameToPath('-home-user-project');
      assert.ok(result.includes('home'));
      assert.ok(result.includes('user'));
    });
  });
});
