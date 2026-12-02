# Head injuries by age and product context

A public research brief for a state health department choosing which head-injury records to review. It uses U.S. emergency department survey estimates from 2022-2024, Census resident populations and published traumatic brain injury mortality rates. [Read the brief](https://achang510.github.io/csce567-head-injury/)

## View the figures

Open the live brief or open `index.html` locally. The five figures and their PDFs are in `assets/`. The explorer offers two aggregate CSV downloads from `data/`.

## Rebuild from five cleaned inputs

The repository includes the Census and Healthy People inputs. To recreate the three NEISS inputs, download the archived annual Excel files for 2022, 2023 and 2024 from the [CPSC NEISS data portal](https://www.cpsc.gov/cgibin/NEISSQuery/Home.aspx). From the repository root, run the following commands, substituting the actual workbook paths.

```sh
python analysis/prepare_neiss.py 2022 path/to/neiss2022.xlsx
python analysis/prepare_neiss.py 2023 path/to/neiss2023.xlsx
python analysis/prepare_neiss.py 2024 path/to/neiss2024.xlsx
python rebuild.py
```

The cleaner checks each workbook's fingerprint and writes the cleaned visits under `data/` on your computer. If you have the five cleaned inputs from the course package, place them in `data/` and run only the last command. The rebuild validates the annual survey estimates, joins the age/year tables, and regenerates the figures, downloads and offline explorer. To redraw the figures alone from the published estimates, run `Rscript figures.R`.

Use Python with pandas, numpy and openpyxl, and R with survey, jsonlite and Cairo graphics. Put Rscript on PATH or set RSCRIPT to its full path. To repeat the Census preparation and Healthy People HTML scrape, run `python analysis/prepare_context.py`. Use its `--help` option for saved-source inputs.

Andrew Chang | CSCE 567 graduate final project. AI assistance is disclosed in the brief.
