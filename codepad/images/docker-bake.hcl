variable "LANGUAGES" {}

variable "IMAGES" {
  default = jsondecode(LANGUAGES).images
}

variable "BASE" {
  default = [for image in IMAGES : image if image.id == "base"][0]
}

group "default" {
  targets = ["image"]
}

target "_common" {
  platforms = ["linux/arm64"]
  attest    = ["type=provenance,disabled=true"]
}

target "debian" {
  inherits = ["_common"]
  context  = "./debian"
  args = {
    DEBIAN_SNAPSHOT = BASE.snapshot
  }
}

target "base" {
  inherits = ["_common"]
  context  = "./base"
  contexts = {
    debian = "target:debian"
  }
}

target "language" {
  name     = language.id
  inherits = ["_common"]
  context  = "./languages/${language.id}"
  matrix = {
    language = [for image in IMAGES : image if image.id != "base"]
  }
  contexts = {
    base   = "target:${try(language.extends, "base")}"
    debian = "target:debian"
  }
}

target "image" {
  name     = "${rootfs.id}-image"
  inherits = ["_common"]
  context  = "./mkfs"
  matrix = {
    rootfs = IMAGES
  }
  contexts = {
    base   = "target:${try(rootfs.extends, "base")}"
    debian = "target:debian"
    rootfs = "target:${rootfs.id}"
  }
  args = {
    IMAGE = rootfs.file
    NAME  = rootfs.id
  }
  output = ["type=local,dest=dist/images"]
}
