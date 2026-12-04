import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { deBase64 } from '../../models/backupCifrado';
import { decodificarTexto } from '../../utils/extratoBancario';

export type ArquivoExtrato = {
  nome: string;
  texto: string;
};

/**
 * Abre o seletor do sistema e devolve o texto do OFX ou CSV escolhido (ou
 * `null` se cancelar). Le os bytes em base64 e decide entre UTF-8 e Latin-1:
 * muitos bancos gravam o OFX em `CHARSET:1252`, e ler como UTF-8 estragaria os
 * acentos.
 */
export async function escolherArquivoExtrato(): Promise<ArquivoExtrato | null> {
  const resultado = await DocumentPicker.getDocumentAsync({
    // O Android nao tem tipo para o OFX: o arquivo chega como binario generico.
    type: ['*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (resultado.canceled || resultado.assets.length === 0) {
    return null;
  }

  const arquivo = resultado.assets[0];
  const base64 = await FileSystem.readAsStringAsync(arquivo.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const bytes = deBase64(base64.replace(/\s/g, ''));

  if (!bytes) {
    throw new Error('Não foi possível ler o arquivo.');
  }

  return { nome: arquivo.name, texto: decodificarTexto(bytes) };
}
