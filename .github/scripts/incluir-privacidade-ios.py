"""Coloca o PrivacyInfo.xcprivacy no projeto iOS gerado pelo Tauri (gen/apple não é versionado).
Copia o arquivo e o declara como recurso no project.yml; depois é preciso rodar `xcodegen generate`.
Rodar logo após `tauri ios init` e ANTES de mexer nos entitlements (o xcodegen regrava o projeto)."""
import re
import shutil
import sys

destino = sys.argv[1] if len(sys.argv) > 1 else 'src-tauri/gen/apple'
yml = f'{destino}/project.yml'
texto = open(yml, encoding='utf-8').read()
if 'PrivacyInfo.xcprivacy' not in texto:
    # Só a lista do alvo (depois de "targets:"); a de targetTemplates não é usada pelo alvo iOS
    antes, marca, alvos = texto.partition('\ntargets:\n')
    entrada = lambda m: f'{m[1]}sources:\n{m[2]}- path: PrivacyInfo.xcprivacy\n{m[2]}  buildPhase: resources\n{m[2]}- '
    novo, n = re.subn(r'(?m)^( +)sources:[ \t]*\n( +)- ', entrada, alvos, count=1)
    if not marca or n != 1:
        sys.exit('::error::project.yml sem a lista "sources" do alvo')
    open(yml, 'w', encoding='utf-8').write(antes + marca + novo)
shutil.copyfile('src-tauri/PrivacyInfo.xcprivacy', f'{destino}/PrivacyInfo.xcprivacy')
print('PrivacyInfo.xcprivacy incluído no projeto iOS')
