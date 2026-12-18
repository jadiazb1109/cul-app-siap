FROM nginx:1.27-alpine

ARG SIAP_GIT_BRANCH
RUN test -n "$SIAP_GIT_BRANCH" || { echo "Indique SIAP_GIT_BRANCH con la rama del repositorio antes de construir." >&2; exit 1; }; \
    printf 'window.SIAP_GIT_BRANCH_BASE64 = "%s";\n' "$(printf '%s' "$SIAP_GIT_BRANCH" | base64 | tr -d '\n')" > /usr/share/nginx/html/branch.js

ENV NGINX_ENVSUBST_OUTPUT_DIR=/usr/share/nginx/html
COPY nginx.conf /etc/nginx/default.conf.template
COPY --chmod=755 render-nginx.sh /docker-entrypoint.d/19-render-nginx.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/19-render-nginx.sh
COPY app/index.html /usr/share/nginx/html/index.html
COPY app/test-pendiente.html /usr/share/nginx/html/test-pendiente.html
COPY app/css /usr/share/nginx/html/css
COPY app/pages /usr/share/nginx/html/pages
COPY app/imagenes /usr/share/nginx/html/imagenes
COPY app/js /usr/share/nginx/html/js
COPY app/js/config.template.js /etc/nginx/templates/config.js.template

EXPOSE 8081
