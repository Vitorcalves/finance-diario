import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { senhaDoBackup } from './senhaBackup';

const ORIGINAL = process.env.EXPO_PUBLIC_SENHA_BACKUP;

afterEach(() => {
  if (ORIGINAL === undefined) {
    delete process.env.EXPO_PUBLIC_SENHA_BACKUP;
  } else {
    process.env.EXPO_PUBLIC_SENHA_BACKUP = ORIGINAL;
  }
});

describe('senhaDoBackup', () => {
  test('devolve a senha da variavel de ambiente como foi escrita', () => {
    process.env.EXPO_PUBLIC_SENHA_BACKUP = 'Uma Senha com espaços';
    assert.equal(senhaDoBackup(), 'Uma Senha com espaços');
  });

  test('sem a variavel, vazia ou so com espacos, nao ha senha', () => {
    delete process.env.EXPO_PUBLIC_SENHA_BACKUP;
    assert.equal(senhaDoBackup(), null);

    process.env.EXPO_PUBLIC_SENHA_BACKUP = '';
    assert.equal(senhaDoBackup(), null);

    process.env.EXPO_PUBLIC_SENHA_BACKUP = '   ';
    assert.equal(senhaDoBackup(), null);
  });
});
