// Node stand-ins for the browser globals the engine uses.
import JSZip from "jszip";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
globalThis.JSZip = JSZip;
globalThis.DOMParser = DOMParser;
globalThis.XMLSerializer = XMLSerializer;
