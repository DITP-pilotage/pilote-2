--
-- Name: metadata_chantier_meteos; Type: TABLE; Schema: raw_data; Owner: postgres
--

CREATE TABLE raw_data.metadata_chantier_meteos (
    ch_meteo_id text,
    ch_meteo_name text,
    ch_meteo_descr text,
    ch_meteo_name_dfakto text
);


ALTER TABLE raw_data.metadata_chantier_meteos OWNER TO postgres;
