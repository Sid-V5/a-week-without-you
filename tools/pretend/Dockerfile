# A stand-in for the image a new Sprite starts from: Linux, node, sudo and a user called sprite.
FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS node
FROM public.ecr.aws/ubuntu/ubuntu:24.04
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends sudo procps ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=node /usr/local/bin/node /usr/local/bin/node
RUN useradd --create-home --shell /bin/bash sprite && echo 'sprite ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/sprite && userdel -r ubuntu 2>/dev/null
CMD ["sleep", "infinity"]
