# syntax=docker/dockerfile:1
# The image of the local CI with the letters of every language of the apps, which only a picture
# needs. The fonts have a stage of their own, so an edit of the code does not download them again.
ARG BASE
FROM ubuntu:24.04 AS fonts
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    fonts-noto-cjk fonts-noto-core

FROM ${BASE}
COPY --from=fonts /usr/share/fonts/ /usr/share/fonts/
