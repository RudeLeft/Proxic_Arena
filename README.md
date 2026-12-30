# Install Proxic Arena

You need a 64-bit Intel or AMD computer with 8 GB of memory or more. Arena takes about 2 GB of disk. It also saves its own copy of every card picture, about 42 GB, and stops by itself before the disk drops below 50 GB free.

## Windows

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and open it. If it asks to install or update WSL, say yes.
2. Download [Install-Proxic-Arena.cmd](https://github.com/RudeLeft/Proxic_Arena/releases/latest/download/Install-Proxic-Arena.cmd) and double-click it. If Windows says it protected your PC, choose **More info**, then **Run anyway**.
3. Your browser opens the setup page. Make the first account.

**To update:** double-click the same file again.

## Linux

Install [Docker](https://docs.docker.com/engine/install/) first. Then use either way below.

### With Portainer (no commands)

1. Open [compose.yaml](install/compose.yaml). This file tells Docker what to download and run. You don't need to change anything in it.
2. At the top right of the file, click **Copy raw file** (the two overlapping squares). The whole file is now copied.
3. In Portainer, open **Stacks** and click **Add stack**. Name it `proxic-arena` and choose **Web editor**.
4. Click in the big text box and press Ctrl+V to paste.
5. Click **Deploy the stack**. The first start downloads about 1.5 GB.
6. In **Containers**, open the log of the one with `setup` in its name. It shows your setup code.
7. Open `http://your-server:8765`, enter the code and make the first account.

**To update:** open the stack, choose **Editor** and click **Update the stack**.

### With a terminal (one line)

1. Paste this line. It makes a `proxic-arena` folder, downloads the file into it and starts Arena:

   ```bash
   mkdir -p ~/proxic-arena && cd ~/proxic-arena && curl -fsSLO https://github.com/RudeLeft/Proxic_Arena/releases/latest/download/compose.yaml && docker compose up -d --wait && docker compose logs setup
   ```

2. It ends by showing your setup code. Open `http://your-server:8765`, enter the code and make the first account.

**To update:** paste the same line again.

## Unraid

1. In **Apps**, search for **Compose Manager Plus** and install it.
2. Open [compose-unraid.yaml](install/compose-unraid.yaml). This file tells Docker what to download and run. You don't need to change anything in it.
3. At the top right of the file, click **Copy raw file** (the two overlapping squares). The whole file is now copied.
4. In Unraid, open **Docker**, then **Compose**, and click **Add Stack**. Name it `proxic-arena`.
5. In the stack's **Compose File** tab, click in the text box, press Ctrl+A and Ctrl+V so the copied file replaces what is there, and save.
6. Click **Compose Up**. The first start downloads about 1.5 GB.
7. On the **Docker** page, click the container with `setup` in its name and choose **Logs**. It shows your setup code.
8. Open `http://your-server:8765`, enter the code and make the first account.

**To update:** on the stack, choose **Check for Updates**, then **Update Stack**.

## If you need to change the yaml file

Do this only if port 8765 is already in use, or you want the data somewhere else. It works with Portainer and Unraid. The Windows file and the Linux line download a fresh copy each time, so a change made there is lost; the Windows file finds a free port by itself.

Change the text before the colon and leave the rest. The data folder is in the file twice, under `setup` and under `arena-server`: change both the same way.

```yaml
ports:
  - "8765:8080" # 8765 is the port you open in the browser
volumes:
  - /mnt/user/appdata/proxic_arena/data:/data # the folder on your server
```

## Playing over the internet

> [!NOTE]
> To play with people outside your home you also need a Cloudflare Tunnel, which you install and configure yourself. Point it at the port you open Arena at (`8765`, unless it was changed), then enter your web address in Arena under **Admin**, **Server and Checks**.
