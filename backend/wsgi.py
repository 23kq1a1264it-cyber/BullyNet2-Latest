import importlib.util
from pathlib import Path

app_file = Path(__file__).with_name("app.py")
spec = importlib.util.spec_from_file_location("bullynet_app_module", app_file)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

application = module.app
