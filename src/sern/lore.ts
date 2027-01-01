import { currentLanguageTag } from '../i18n';
import { WorldLineId } from '../worldLines';
import { sernText } from './strings';

export function getLine(id: WorldLineId): { boot: string; status: string; msgs: string[]; events: string[]; clean: string; broken: string } {
  const language = currentLanguageTag();
  const statuses = {
    alpha: language === 'pt-br' ? 'DISTOPIA DE 2036 EM CURSO' : language === 'es' ? 'DISTOPÍA DE 2036 EN CURSO' : '2036 DYSTOPIA IN PROGRESS',
    beta: language === 'pt-br' ? 'RISCO DE CONFLITO GLOBAL' : language === 'es' ? 'RIESGO DE CONFLICTO GLOBAL' : 'GLOBAL CONFLICT RISK',
    steinsGate: language === 'pt-br' ? 'FUTURO NÃO DETERMINADO' : language === 'es' ? 'FUTURO NO DETERMINADO' : 'FUTURE UNDETERMINED'
  };
  const key = id === 'alpha' ? 'Alpha' : id === 'beta' ? 'Beta' : 'Steins';
  return {
    boot: sernText(`lore${key}Boot`),
    status: statuses[id],
    msgs: id === 'alpha' ? [sernText('loreAlphaMsg1'), sernText('loreAlphaMsg2'), sernText('loreAlphaMsg3')] : id === 'beta' ? [sernText('loreBetaMsg1'), sernText('loreBetaMsg2'), sernText('loreBetaMsg3')] : [sernText('loreSteinsMsg1'), sernText('loreSteinsMsg2'), sernText('loreSteinsMsg3')],
    events: id === 'alpha' ? [sernText('loreAlphaEvent1'), sernText('loreAlphaEvent2')] : id === 'beta' ? [sernText('loreBetaEvent1'), sernText('loreBetaEvent2')] : [sernText('loreSteinsEvent1'), sernText('loreSteinsEvent2')],
    clean: sernText(`lore${key}Clean`),
    broken: sernText(`lore${key}Broken`)
  };
}

const archiveSets: Record<'en' | 'pt-br' | 'es', [string, string, string][]> = {
  en: [
    ['JOHN TITOR', 'LEVEL 2', 'A traveler from 2036 posting on @channel. The logs point to Amane Suzuha.'],
    ['IBN 5100', 'LEVEL 4', 'An old computer said to read SERN’s proprietary code. Keep the things you learn documented.'],
    ['PROJECT AMADEUS', 'LEVEL 3', 'An AI built from Makise Kurisu’s recorded memories. The logs say she dislikes the label.'],
    ['PHONEWAVE', 'LEVEL 4', 'A microwave with a phone attached. Sends D-Mails. Turns bananas into gel. Testing is advised.'],
    ['READING STEINER', 'LEVEL 5', 'Okabe keeps his memories between World Lines. Version control can help with yours.'],
    ['OPERATION SKULD', 'LEVEL 5', 'Change the cause without changing the observed result. A good refactor follows the same idea.'],
    ['SERN INTERNAL / Z PROGRAM', 'RESTRICTED', 'Human tests involving miniature black holes. The outcome was... gelatinous.'],
    ['TEMPORAL EXPERIMENTS', 'RESTRICTED', 'A D-Mail is limited to 36 bytes. Keep commit messages short, but useful.']
  ],
  'pt-br': [
    ['JOHN TITOR', 'NÍVEL 2', 'Viajante de 2036 postando no @channel. Os registros apontam para Amane Suzuha.'],
    ['IBN 5100', 'NÍVEL 4', 'Computador antigo que lê o código proprietário da SERN. Documente o que descobrir.'],
    ['PROJECT AMADEUS', 'NÍVEL 3', 'IA criada a partir das memórias registradas de Makise Kurisu. Ela não gosta muito do rótulo.'],
    ['PHONEWAVE', 'NÍVEL 4', 'Micro-ondas com telefone acoplado. Envia D-Mails. Transforma banana em gel. Testes são recomendados.'],
    ['READING STEINER', 'NÍVEL 5', 'Okabe mantém as memórias entre World Lines. Controle de versão pode ajudar com as suas.'],
    ['OPERATION SKULD', 'NÍVEL 5', 'Mude a causa sem alterar o resultado observado. Um bom refactor segue a mesma ideia.'],
    ['SERN INTERNAL / Z PROGRAM', 'RESTRITO', 'Testes humanos com mini buracos negros. O resultado foi... gelatinoso.'],
    ['TEMPORAL EXPERIMENTS', 'RESTRITO', 'Um D-Mail tem limite de 36 bytes. Mantenha mensagens de commit curtas e úteis.']
  ],
  es: [
    ['JOHN TITOR', 'NIVEL 2', 'Un viajero de 2036 que publica en @channel. Los registros apuntan a Amane Suzuha.'],
    ['IBN 5100', 'NIVEL 4', 'Un ordenador antiguo que lee el código propietario de SERN. Documenta lo que descubras.'],
    ['PROJECT AMADEUS', 'NIVEL 3', 'Una IA creada a partir de recuerdos grabados de Makise Kurisu. No le gusta mucho esa etiqueta.'],
    ['PHONEWAVE', 'NIVEL 4', 'Un microondas con teléfono. Envía D-Mails. Convierte plátanos en gel. Conviene probarlo.'],
    ['READING STEINER', 'NIVEL 5', 'Okabe conserva sus recuerdos entre World Lines. El control de versiones puede ayudarte con los tuyos.'],
    ['OPERATION SKULD', 'NIVEL 5', 'Cambia la causa sin alterar el resultado observado. Una buena refactorización sigue la misma idea.'],
    ['SERN INTERNAL / Z PROGRAM', 'RESTRINGIDO', 'Pruebas humanas con miniagujeros negros. El resultado fue... gelatinoso.'],
    ['TEMPORAL EXPERIMENTS', 'RESTRINGIDO', 'Un D-Mail tiene un límite de 36 bytes. Mantén los mensajes de commit breves y útiles.']
  ]
};

const protocolSets: Record<'en' | 'pt-br' | 'es', string[]> = {
  en: ['READING STEINER ...... compare before and after (git diff)', 'OPERATION SKULD ...... change the cause, preserve the result', 'OBSERVATION .......... reproduce the issue before editing', 'SYNCHRONIZATION ...... save and pull before pushing', 'PHONEWAVE ............ test in isolation, never in production', 'DIVERGENCE MONITOR ... one small change per commit'],
  'pt-br': ['READING STEINER ...... compare o antes e o depois (git diff)', 'OPERATION SKULD ...... mude a causa sem quebrar o resultado', 'OBSERVATION .......... reproduza o problema antes de mexer', 'SYNCHRONIZATION ...... salve e faça pull antes do push', 'PHONEWAVE ............ teste em ambiente isolado, nunca em produção', 'DIVERGENCE MONITOR ... um commit pequeno por mudança'],
  es: ['READING STEINER ...... compara el antes y el después (git diff)', 'OPERATION SKULD ...... cambia la causa sin alterar el resultado', 'OBSERVATION .......... reproduce el problema antes de editar', 'SYNCHRONIZATION ...... guarda y haz pull antes de push', 'PHONEWAVE ............ prueba en un entorno aislado, nunca en producción', 'DIVERGENCE MONITOR ... un cambio pequeño por commit']
};

export function getArchives() { return archiveSets[currentLanguageTag() as 'en' | 'pt-br' | 'es']; }
export function getProtocols() { return protocolSets[currentLanguageTag() as 'en' | 'pt-br' | 'es']; }