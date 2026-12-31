{
    "name": "Inu List Toolkit",
    "summary": "Column filters, remembered widths and optional row stripes for everyday Odoo lists",
    "version": "17.0.1.0.0",
    "category": "Productivity",
    "author": "Inu Apps",
    "support": "p1nu@outlook.com",
    "license": "LGPL-3",
    "depends": ["web"],
    "assets": {"web.assets_backend": [
        "inu_list_toolkit/static/src/js/filter_logic.js",
        "inu_list_toolkit/static/src/js/list_toolkit.js",
        "inu_list_toolkit/static/src/xml/list_toolkit.xml",
        "inu_list_toolkit/static/src/scss/list_toolkit.scss",
    ]},
    "images": ["static/description/cover_screenshot.png", "static/description/setup.png", "static/description/results.png"],
    "installable": True,
    "application": False,
}

