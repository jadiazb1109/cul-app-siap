FROM nginx:1.27-alpine

ENV NGINX_ENVSUBST_OUTPUT_DIR=/usr/share/nginx/html
COPY nginx.conf /etc/nginx/default.conf.template
COPY --chmod=755 render-nginx.sh /docker-entrypoint.d/19-render-nginx.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/19-render-nginx.sh
COPY app/index.html /usr/share/nginx/html/index.html
COPY app/css /usr/share/nginx/html/css
COPY app/pages /usr/share/nginx/html/pages
COPY app/imagenes /usr/share/nginx/html/imagenes
COPY app/js /usr/share/nginx/html/js
COPY app/js/config.template.js /etc/nginx/templates/config.js.template

EXPOSE 8081
