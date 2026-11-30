CREATE TABLE public.water_home_widgets (
    user_id text NOT NULL,
    organization_id text NOT NULL,
    layout text NOT NULL CHECK (json_typeof(layout::json) = 'object'),
    PRIMARY KEY (user_id, organization_id)
);
ALTER TABLE public.water_home_widgets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.water_home_widgets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.water_home_widgets TO service_role;

CREATE FUNCTION public.water_widget_preferences(widget_user text, widget_org text, widget_layout text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE saved text;
BEGIN
    IF widget_layout IS NULL THEN
        SELECT layout INTO saved FROM public.water_home_widgets
        WHERE user_id = widget_user AND organization_id = widget_org;
    ELSE
        INSERT INTO public.water_home_widgets (user_id, organization_id, layout)
        VALUES (widget_user, widget_org, widget_layout)
        ON CONFLICT (user_id, organization_id) DO UPDATE SET layout = EXCLUDED.layout
        RETURNING layout INTO saved;
    END IF;
    RETURN saved;
END;
$$;
REVOKE ALL ON FUNCTION public.water_widget_preferences(text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.water_widget_preferences(text,text,text) TO service_role;
NOTIFY pgrst, 'reload schema';