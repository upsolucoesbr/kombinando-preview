# Kombinando a Dieta — site institucional

Versão otimizada para hospedagem estática (GitHub Pages ou equivalente), sem dependências de instalação ou build.

## Publicação

1. Extraia o ZIP.
2. Envie **todo o conteúdo extraído** para a raiz do repositório ou para a pasta de publicação do GitHub Pages, substituindo o index.html anterior. Mantenha a estrutura abaixo.
3. Faça o commit e o push. No GitHub Pages, configure a origem de publicação para a branch e pasta em que os arquivos foram enviados.
4. Abra o endereço publicado e confira o site no celular e no desktop.

```
index.html
site.css
site.js
.nojekyll
assets/
  imagens/
    ... arquivos WebP
README.md
```

O HTML utiliza somente caminhos relativos para os recursos locais, portanto funciona também em uma subpasta. Não é necessário instalar Node.js ou executar comandos de compilação.

As imagens do topo foram preservadas exatamente como no arquivo original. As demais imagens foram dimensionadas e compactadas em WebP, sem mudar seu conteúdo ou enquadramento. As fontes Google e os links externos originais foram mantidos.

O HTML, CSS, JS e imagens precisam permanecer juntos: enviar somente o index.html não é suficiente.
