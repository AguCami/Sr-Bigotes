"""Convierte un .glb en .gltf.json: el mismo glTF en texto, con el binario
embebido en base64. Sirve para hostings que no aceptan archivos .glb.

    python3 tools/blender/glb_a_json.py assets/modelos/letras.glb
"""
import base64, json, struct, sys

for ruta in sys.argv[1:]:
    datos = open(ruta, "rb").read()
    magia, version, _ = struct.unpack_from("<4sII", datos, 0)
    assert magia == b"glTF" and version == 2, ruta
    pos, gltf, binario = 12, None, b""
    while pos < len(datos):
        largo, tipo = struct.unpack_from("<I4s", datos, pos)
        trozo = datos[pos + 8:pos + 8 + largo]
        if tipo == b"JSON":
            gltf = json.loads(trozo)
        elif tipo == b"BIN\0":
            binario = trozo
        pos += 8 + largo
    gltf["buffers"][0]["uri"] = "data:application/octet-stream;base64," + base64.b64encode(binario).decode()
    salida = ruta[:-4] + ".gltf.json"
    with open(salida, "w") as f:
        json.dump(gltf, f, separators=(",", ":"))
    print(salida)
