#!/usr/bin/env bash
# Instancia de evaluación de un solo análisis, en un runner Linux con Docker.
set -euo pipefail
cd "$(dirname "$0")/.."
servidor='sonarqube:26.11.0.134175-community'
scanner='sonarsource/sonar-scanner-cli:12.2.0.4256_8.1.0'
host='http://127.0.0.1:9000'
proyecto='concilia-stock'
test -s build/informes/jacoco.xml
mkdir -p .scannerwork build/informes
rm -f .scannerwork/report-task.txt
id=$(docker run -d -p 127.0.0.1:9000:9000 --ulimit nofile=131072:131072 \
     --ulimit nproc=8192:8192 "$servidor")
# Solo se eliminan el contenedor que acaba de crear este script y sus volúmenes anónimos.
trap 'docker rm -fv "$id" >/dev/null 2>&1 || true' EXIT
estado=''
for ((intento=1; intento<=90; intento++)); do
    estado=$(curl -fs --max-time 4 "$host/api/system/status" | jq -r .status) || estado=''
    if [[ "$estado" == UP ]]; then break; fi
    sleep 4
done
if [[ "$estado" != UP ]]; then
    docker logs --tail 70 "$id" >&2
    exit 1
fi

clave="$(openssl rand -hex 24)Aa1!"
if [[ "${GITHUB_ACTIONS:-}" == true ]]; then printf '::add-mask::%s\n' "$clave"; fi
api=(curl --fail-with-body --silent --show-error --max-time 30)
"${api[@]}" -u admin:admin -X POST "$host/api/users/change_password" \
    --data-urlencode login=admin --data-urlencode previousPassword=admin \
    --data-urlencode "password=$clave" >/dev/null
"${api[@]}" -u "admin:$clave" -X POST "$host/api/projects/create" \
    --data-urlencode "project=$proyecto" --data-urlencode name=ConciliaStock \
    --data-urlencode visibility=private >/dev/null
# El laboratorio conserva el perfil base y activa la regla de su caso de calibración.
perfil="ConciliaStock Java"
perfiles="$host/api/qualityprofiles"
admin_api=("${api[@]}" -u "admin:$clave")
base=$("${admin_api[@]}" -G "$perfiles/search" --data-urlencode language=java \
    --data-urlencode defaults=true | jq -er '.profiles[] | select(.isDefault) | .key')
perfil_id=$("${admin_api[@]}" -X POST "$perfiles/copy" --data-urlencode "fromKey=$base" \
    --data-urlencode "toName=$perfil" | jq -er .key)
"${admin_api[@]}" -X POST "$perfiles/activate_rule" --data-urlencode "key=$perfil_id" \
    --data-urlencode rule=java:S1481 >/dev/null
"${admin_api[@]}" -X POST "$perfiles/add_project" --data-urlencode language=java \
    --data-urlencode "qualityProfile=$perfil" --data-urlencode "project=$proyecto" >/dev/null

token=$("${api[@]}" -u "admin:$clave" -X POST "$host/api/user_tokens/generate" \
    --data-urlencode name=analisis-laboratorio --data-urlencode type=PROJECT_ANALYSIS_TOKEN \
    --data-urlencode "projectKey=$proyecto" | jq -er .token)
if [[ "${GITHUB_ACTIONS:-}" == true ]]; then printf '::add-mask::%s\n' "$token"; fi

# La imagen usa /tmp/.scannerwork. El runner conserva el informe en su carpeta .scannerwork.
rc_scan=0
SONAR_TOKEN="$token" docker run --rm --network host --user "$(id -u):$(id -g)" \
    -e SONAR_TOKEN -e "SONAR_HOST_URL=$host" -e SONAR_USER_HOME=/tmp/sonar-home \
    -v "$PWD:/usr/src:ro" -v "$PWD/.scannerwork:/tmp/.scannerwork:rw" \
    -w /usr/src "$scanner" || rc_scan=$?

if [[ ! -s .scannerwork/report-task.txt ]]; then
    printf '%s\n' 'El scanner no entregó un identificador de análisis.' >&2
    exit 1
fi
rc_politica=0
SONAR_LAB_PASSWORD="$clave" python3 scripts/evaluar_sonar.py || rc_politica=$?
if ((rc_scan != 0 || rc_politica != 0)); then exit 1; fi
