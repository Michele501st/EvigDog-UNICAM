FROM nginx:alpine

# Configurazione Nginx con proxy per le API
COPY nginx.conf /etc/nginx/conf.d/default.conf

# File statici del sito
COPY . /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
